package main

import (
	"encoding/base64"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/google/uuid"
	"liankang/internal/consortium"
)

func valid(s string, max int) bool {
	return strings.TrimSpace(s) != "" && utf8.RuneCountInString(s) <= max
}
func validImage(s string) bool {
	prefix, body, ok := strings.Cut(s, ",")
	if !ok || len(s) > 600000 {
		return false
	}
	data, err := base64.StdEncoding.DecodeString(body)
	if err != nil || len(data) > 430*1024 {
		return false
	}
	mime := http.DetectContentType(data)
	return (mime == "image/jpeg" || mime == "image/webp" || mime == "image/png") && prefix == "data:"+mime+";base64"
}
func newPatient(name string, demo bool) Patient {
	return Patient{Demo: demo, Members: []Member{{name, "本人"}}, Bookings: []Booking{}, Bills: []Bill{}, Visits: []Visit{}, Records: []Record{}, Orders: []Order{}, Feedback: []Note{}, Metrics: []Note{}}
}
func (q *request) record(u *Patient, p Payload) (string, error) {
	b, salt, err := q.chain.Put(q.tx, p)
	if err != nil {
		return "", err
	}
	id := uuid.NewString()
	u.Records = slices.Insert(u.Records, 0, Record{id, p, salt, b})
	return id, nil
}
func (q *request) seed(u *Patient) error {
	name := u.Members[0].Name
	for _, p := range []Payload{
		{Kind: "电子病历", Title: "全科门诊复诊", Member: name, Body: "示例病历 · 常规随访，建议记录日常健康指标。"},
		{Kind: "电子处方", Title: "门诊药房 · 示例处方", Member: name, Body: "演示药品 A × 1 盒（无临床效力）"},
	} {
		if _, err := q.record(u, p); err != nil {
			return err
		}
	}
	if err := q.book(u, doctors[0], name, day(1), "09:30"); err != nil {
		return err
	}
	if err := q.pay(u, &u.Bills[0]); err != nil {
		return err
	}
	if _, err := q.record(u, Payload{Kind: "检查报告", Title: "血常规检验报告", Member: name, Body: "检验科 · 静脉血\n\n白细胞计数　6.4 × 10⁹/L\n血红蛋白　　132 g/L\n血小板计数　232 × 10⁹/L\n\n演示数据，请以医生解读为准。"}); err != nil {
		return err
	}
	u.bill("血常规检验费", name, 25, "")
	return nil
}
func (u *Patient) bill(title, member string, fee int, ref string) {
	u.Bills = slices.Insert(u.Bills, 0, Bill{ID: uuid.NewString(), Title: title, Member: member, Fee: fee, Ref: ref, Time: now(), Status: "待缴费"})
}
func (q *request) book(u *Patient, d Doctor, member, date, slot string) error {
	b := Booking{ID: uuid.NewString(), Doc: d.ID, Member: member, Date: date, Time: slot, Status: "待就诊"}
	proof, err := q.record(u, Payload{Kind: "挂号凭证", Title: d.Dept + " · " + d.Name, Member: member, Body: fmt.Sprintf("%s %s 门诊楼 %d 层", date, slot, d.ID+2), Booking: b.ID})
	if err != nil {
		return err
	}
	b.Proof = proof
	u.Bookings = slices.Insert(u.Bookings, 0, b)
	u.bill(d.Dept+"挂号费", member, d.Fee, b.ID)
	return nil
}
func (q *request) pay(u *Patient, b *Bill) error {
	if b == nil || b.Status != "待缴费" {
		return problem("当前账单不可支付")
	}
	proof, err := q.record(u, Payload{Kind: "电子票据", Title: b.Title, Member: b.Member, Body: fmt.Sprintf("模拟支付成功，金额 ¥%d.00", b.Fee), Order: b.ID})
	if err != nil {
		return err
	}
	b.Proof = proof
	b.Status = "已缴费"
	return nil
}
func (q *request) apply(op string, a Input) (any, error) {
	doc, physician := q.doctor()
	target := q.owner
	if physician {
		if !slices.Contains([]string{"accept", "send", "finish", "report"}, op) || a.Owner == "" {
			return nil, invalid
		}
		target = a.Owner
	}
	u, err := q.load(target, physician)
	if err != nil {
		return nil, err
	}
	if op == "verify" {
		r := u.Record(a.ID)
		if r == nil {
			return nil, invalid
		}
		result := q.chain.Verify(q.tx, r.Block, r.Salt, r.Payload)
		if r.Payload.Transcript != "" {
			v := u.Visit(r.Payload.Visit)
			same := v != nil && v.Transcript() == r.Payload.Transcript
			result.Transcript = &same
			result.OK = result.OK && same
		}
		return result, nil
	}
	if physician {
		v := u.Visit(a.ID)
		if v == nil || v.Doc != doc {
			return nil, problem("无权访问该问诊")
		}
	}
	if err = q.change(&u, op, a, physician || (u.Demo && a.AsDoctor)); err != nil {
		return nil, err
	}
	data := consortium.JSON(u)
	if q.public && len(data) > 6000000 && op == "send" && a.Image != "" {
		return nil, problem("本次演示的图片空间已满")
	}
	_, err = q.tx.Exec("UPDATE users SET state=? WHERE id=?", q.seal(data), target)
	return nil, err
}
func (q *request) change(u *Patient, op string, a Input, isDoc bool) error {
	if slices.Contains([]string{"book", "consult", "package", "metric"}, op) && !u.HasMember(a.Member) {
		return invalid
	}
	switch op {
	case "read":
		u.Read = now()
	case "member":
		if !valid(a.Name, 16) || !valid(a.Relation, 8) {
			return invalid
		}
		if u.HasMember(a.Name) || len(u.Members) >= 10 {
			return problem("姓名已存在或已达上限")
		}
		u.Members = append(u.Members, Member{a.Name, a.Relation})
	case "book":
		if !a.validDoc() || !slices.Contains(slots, a.Time) || a.Date < day(0) || a.Date > day(6) || !future(a.Date, a.Time) {
			return problem("请选择未来七天内有效时段")
		}
		busy, err := q.busy(u)
		if err != nil {
			return err
		}
		if slices.Contains(busy, keyFor(*a.Doc, a.Date, a.Time)) {
			return problem("该时段已约满，请刷新重试")
		}
		return q.book(u, doctors[*a.Doc], a.Member, a.Date, a.Time)
	case "cancel", "queue":
		b := u.Booking(a.ID)
		if b == nil || b.Status != "待就诊" {
			return invalid
		}
		fee := u.Fee(b.ID)
		if fee == nil {
			return invalid
		}
		if op == "queue" {
			if b.Date != day(0) || fee.Status != "已缴费" {
				return problem("请在就诊当天完成缴费后签到")
			}
			b.Status = "已签到"
			b.Number = slices.Index(slots, b.Time) + 1
			return nil
		}
		if !future(b.Date, b.Time) {
			return problem("当前无法取消")
		}
		b.Status = "已取消"
		if fee.Status == "已缴费" {
			fee.Status = "已退款"
		} else {
			fee.Status = "已取消"
		}
		_, err := q.record(u, Payload{Kind: "退号凭证", Title: doctors[b.Doc].Dept + "退号", Member: b.Member, Body: b.Date + " " + b.Time + " · " + fee.Status, Booking: b.ID})
		return err
	case "pay":
		return q.pay(u, u.Bill(a.ID))
	case "consult":
		if !a.validDoc() || !valid(a.Text, 1500) {
			return invalid
		}
		v := Visit{ID: uuid.NewString(), Doc: *a.Doc, Member: a.Member, Status: "待接诊", Messages: []Message{{Time: now(), Text: a.Text}}}
		u.Visits = slices.Insert(u.Visits, 0, v)
	case "order":
		r := u.Record(a.ID)
		if r == nil || r.Payload.Kind != "电子处方" || u.Ordered(a.ID) {
			return invalid
		}
		if a.Method == "配送到家" {
			if !valid(a.Address, 100) {
				return problem("请填写虚构配送地址")
			}
		} else if a.Method == "到院自取" {
			a.Address = ""
		} else {
			return invalid
		}
		u.Orders = slices.Insert(u.Orders, 0, Order{a.ID, a.Method, now(), a.Address})
	case "package":
		if a.Item == nil || *a.Item < 0 || *a.Item >= len(packages) {
			return invalid
		}
		item := packages[*a.Item]
		info := a.Date
		if *a.Item == 2 {
			if !valid(a.Number, 20) {
				return invalid
			}
			info = a.Number
		} else if a.Date < day(1) || a.Date > day(6) || !future(a.Date, "08:30") {
			return invalid
		}
		u.bill(item.Name+" · "+info, a.Member, item.Fee, uuid.NewString())
	case "metric":
		if !valid(a.Text, 200) {
			return invalid
		}
		u.Metrics = slices.Insert(u.Metrics, 0, Note{Member: a.Member, Time: now(), Text: a.Text})
	case "feedback":
		if !valid(a.Text, 500) {
			return invalid
		}
		u.Feedback = slices.Insert(u.Feedback, 0, Note{ID: uuid.NewString(), Time: now(), Text: a.Text})
	default:
		return q.chat(u, op, a, isDoc)
	}
	return nil
}
func (q *request) chat(u *Patient, op string, a Input, isDoc bool) error {
	v := u.Visit(a.ID)
	if v == nil {
		return problem("无权访问该问诊")
	}
	switch op {
	case "share":
		if !v.Active() {
			return invalid
		}
		if a.Share != "" {
			r := u.Record(a.Share)
			if r == nil || r.Payload.Member != v.Member || (r.Payload.Kind != "检查报告" && r.Payload.Kind != "电子病历") {
				return invalid
			}
		}
		v.Share = a.Share
	case "accept":
		if !isDoc || v.Status != "待接诊" {
			return invalid
		}
		v.Status = "问诊中"
	case "close":
		if v.Status != "待接诊" {
			return invalid
		}
		v.Status = "已取消"
		v.Share = ""
	case "send":
		if !v.Active() || (isDoc && v.Status != "问诊中") {
			return problem("请检查接诊状态")
		}
		if len(v.Messages) >= 150 {
			return problem("对话过长，请重新问诊")
		}
		if a.Image != "" {
			if !validImage(a.Image) {
				return problem("仅支持 430 KB 以内的 JPG、PNG 或 WebP 图片")
			}
			a.Text = ""
		} else if !valid(a.Text, 1500) {
			return invalid
		}
		v.Messages = append(v.Messages, Message{Time: now(), Text: a.Text, Image: &a.Image, Doctor: isDoc})
	case "report", "finish":
		if !isDoc || v.Status != "问诊中" || !valid(a.Text, 1500) {
			return invalid
		}
		if op == "report" {
			if !valid(a.Title, 60) {
				return invalid
			}
			_, err := q.record(u, Payload{Kind: "检查报告", Title: a.Title, Member: v.Member, Body: a.Text, Visit: v.ID, Doc: &v.Doc})
			return err
		}
		if a.RX != "" && !valid(a.RX, 500) {
			return invalid
		}
		d := doctors[v.Doc]
		title := d.Dept + " · " + d.Name
		proof, err := q.record(u, Payload{Kind: "电子病历", Title: title, Member: v.Member, Body: a.Text, Visit: v.ID, Transcript: v.Transcript()})
		if err != nil {
			return err
		}
		if a.RX != "" {
			if _, err = q.record(u, Payload{Kind: "电子处方", Title: title, Member: v.Member, Body: a.RX, Visit: v.ID}); err != nil {
				return err
			}
		}
		v.Summary = a.Text
		v.Proof = proof
		v.Share = ""
		v.Status = "已结束"
	case "review":
		if v.Status != "已结束" || v.Rating != 0 || a.Rating < 1 || a.Rating > 5 {
			return invalid
		}
		v.Rating = a.Rating
	default:
		return invalid
	}
	return nil
}
