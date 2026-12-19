package main

import (
	"bytes"
	"cmp"
	"embed"
	"html/template"
	"log"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"

	"liankang/internal/consortium"
)

//go:embed templates/*.html
var pages embed.FS
var nav = []string{"首页", "预约挂号", "在线问诊", "健康档案", "便民服务"}
var services = []string{"我的预约", "我的问诊", "报告查询", "在线缴费", "电子病历", "电子处方", "电子票据", "就诊人管理", "体检预约", "住院服务", "健康记录", "联盟链存证", "就医指南", "健康科普", "意见反馈", "导诊助手", "医生工作台", "消息中心"}
var kinds = []string{"全部", "检查报告", "电子病历", "电子处方", "电子票据", "挂号凭证", "退号凭证"}
var names = []string{"链康医院", "检验中心", "中心药房"}
var messages = map[string]string{
	"login": "登录成功", "logout": "已切换到新演示空间", "register": "注册成功", "physician": "已进入医生工作台",
	"consult": "已发起问诊", "book": "预约成功，挂号凭证已上链", "cancel": "退号凭证已上链", "pay": "缴费成功，电子票据已上链", "queue": "已签到", "report": "报告已生成", "finish": "病历已归档", "order": "已提交申请", "package": "已生成待缴账单", "share": "资料授权已更新", "member": "已添加就诊人", "metric": "指标已保存", "feedback": "已记录反馈", "review": "感谢评价", "close": "问诊已取消", "accept": "已接诊", "read": "已全部标为已读",
}

type View struct {
	*State
	Cue                                                  string
	Page, Name, CSRF, Notice, Tab, Query, Date, Greeting string
	Doctors                                              []Doctor
	Records                                              []Record
	Chats                                                []Visit
	Dates                                                []string
	D                                                    Doctor
	R                                                    *Record
	V                                                    *Visit
	Check                                                *consortium.Result
	Desk, Unread                                         bool
	Due, Reports                                         int
	Next                                                 *Booking
}

func (v *View) Available(slot string) bool {
	return future(v.Date, slot) && !slices.Contains(v.Busy, keyFor(v.D.ID, v.Date, slot))
}
func (v *View) Link(chat Visit) string {
	p := url.Values{"p": {"诊聊"}, "id": {chat.ID}}
	if v.Desk {
		p.Set("desk", "1")
	}
	return "?" + p.Encode()
}
func view(s *State, q url.Values, token string) (*View, error) {
	v := &View{State: s, Page: q.Get("p"), CSRF: token, Tab: q.Get("tab"), Query: strings.TrimSpace(q.Get("q")), Date: q.Get("date"), Notice: messages[q.Get("done")]}
	if v.Page == "" {
		v.Page = "首页"
	}
	if v.Tab == "" {
		v.Tab = "全部"
	}
	if s.Physician {
		v.Name = doctors[s.DocID].Name
		if v.Page != "诊聊" && v.Page != "消息流" && v.Page != "账号" {
			v.Page = "医生工作台"
		}
	} else {
		v.Name = s.Members[0].Name
		if v.Page == "医生工作台" && !s.Demo {
			v.Page = "账号"
		}
	}
	v.Desk = s.Physician || s.Demo && (v.Page == "医生工作台" || q.Get("desk") == "1")
	hour := time.Now().In(china).Hour()
	switch {
	case hour < 6:
		v.Greeting = "夜深了"
	case hour < 12:
		v.Greeting = "上午好"
	case hour < 14:
		v.Greeting = "中午好"
	case hour < 18:
		v.Greeting = "下午好"
	default:
		v.Greeting = "晚上好"
	}
	for i := range 7 {
		v.Dates = append(v.Dates, day(i))
	}
	if !slices.Contains(v.Dates, v.Date) {
		v.Date = day(1)
	}
	switch v.Page {
	case "医生详情", "选择时段", "发起问诊":
		id, err := strconv.Atoi(q.Get("doc"))
		if err != nil || id < 0 || id >= len(doctors) {
			return nil, invalid
		}
		v.D = doctors[id]
	case "凭证详情", "导出凭证":
		v.R = s.Record(q.Get("id"))
		if v.R == nil {
			return nil, problem("找不到该凭证")
		}
	case "诊聊", "消息流":
		v.V = s.Visit(q.Get("id"))
		if v.V == nil {
			return nil, problem("找不到该问诊")
		}
		if s.Demo && v.V.Active() {
			if r := s.Record(v.V.Share); r != nil {
				v.V.Shared = &r.Payload
			}
		}
	case "账号", "导出公钥":
	default:
		if !slices.Contains(nav, v.Page) && !slices.Contains(services, v.Page) {
			return nil, invalid
		}
	}
	for _, d := range doctors {
		if !strings.Contains(d.Name+d.Dept+d.Field+d.Rank, v.Query) {
			continue
		}
		if v.Tab != "全部" && !strings.Contains(d.Dept, v.Tab) && !(v.Tab == "外科" && d.Dept == "骨科") {
			continue
		}
		v.Doctors = append(v.Doctors, d)
		if v.Page == "首页" && len(v.Doctors) == 4 {
			break
		}
	}
	kind := "全部"
	if v.Page == "健康档案" || v.Page == "联盟链存证" {
		kind = v.Tab
	} else if v.Page == "报告查询" {
		kind = "检查报告"
	} else if slices.Contains(kinds, v.Page) {
		kind = v.Page
	}
	for _, r := range s.Records {
		if r.Payload.Kind == "检查报告" {
			v.Reports++
		}
		if r.Block.Time > s.Read {
			v.Unread = true
		}
		if kind == "全部" || r.Payload.Kind == kind {
			v.Records = append(v.Records, r)
		}
	}
	for _, b := range s.Bills {
		if b.Status == "待缴费" {
			v.Due += b.Fee
		}
	}
	for i, b := range s.Bookings {
		if b.Status == "待就诊" && future(b.Date, b.Time) && (v.Next == nil || b.Date+b.Time < v.Next.Date+v.Next.Time) {
			v.Next = &s.Bookings[i]
		}
	}
	for _, chat := range s.Visits {
		if chat.Last().Time > s.Read {
			v.Unread = true
		}
		d := doctors[chat.Doc]
		matches := strings.Contains(chat.Member+d.Name+d.Dept, v.Query) || slices.ContainsFunc(chat.Messages, func(m Message) bool { return strings.Contains(m.Text, v.Query) })
		if matches && (v.Tab == "全部" || chat.Status == v.Tab) {
			v.Chats = append(v.Chats, chat)
		}
	}
	slices.SortStableFunc(v.Chats, func(a, b Visit) int { return cmp.Compare(b.Last().Time, a.Last().Time) })
	return v, nil
}

var html = template.Must(template.New("site").Funcs(template.FuncMap{
	"stamp": stamp, "day": day, "future": future, "doc": func(i int) Doctor { return doctors[i] },
	"doctors": func() []Doctor { return doctors }, "nav": func() []string { return nav }, "services": func() []string { return services },
	"tabs": func() []string {
		return []string{"全部", "内科", "外科", "儿科", "妇科", "皮肤科", "眼科"}
	},
	"chatTabs": func() []string { return []string{"全部", "待接诊", "问诊中", "已结束", "已取消"} },
	"kinds":    func() []string { return kinds }, "nodes": func() []string { return names }, "slots": func() []string { return slots },
	"packages": func() any { return packages }, "floor": func(i int) int { return i + 2 },
	"photo": func(s *string) template.URL {
		if s != nil && validImage(*s) {
			return template.URL(*s)
		}
		return ""
	},
}).ParseFS(pages, "templates/*.html"))

func render(w http.ResponseWriter, status int, name string, data any) {
	var b bytes.Buffer
	if err := html.ExecuteTemplate(&b, name, data); err != nil {
		log.Println(err)
		http.Error(w, "页面渲染失败", 500)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(status)
	w.Write(b.Bytes())
}
