package main

import (
	"encoding/json"
	"fmt"
	"liankang/internal/consortium"
	"slices"
	"time"
)

type Doctor struct {
	ID                                   int
	Name, Rank, Dept, Field, Star, Count string
	Fee                                  int
}

var doctors = []Doctor{
	{0, "张明远", "主任医师", "心血管内科", "高血压、冠心病、心律失常、胸闷心悸", "4.9", "3,268", 50},
	{1, "李婉清", "副主任医师", "皮肤科", "湿疹、痤疮、荨麻疹、过敏性皮炎", "4.9", "2,856", 35},
	{2, "陈宇航", "主治医师", "呼吸内科", "慢性咳嗽、感冒发热、支气管炎、哮喘", "4.8", "1,920", 25},
	{3, "周晓梅", "主任医师", "儿科", "儿童感冒、发热、小儿腹泻、生长发育", "4.9", "4,012", 50},
	{4, "王建华", "主任医师", "骨科", "颈椎病、腰背疼痛、关节炎、运动损伤", "4.9", "3,014", 50},
	{5, "徐静", "主治医师", "妇科", "月经不调、妇科炎症、女性健康管理", "4.8", "1,356", 25},
	{6, "吴昊", "副主任医师", "消化内科", "胃痛、消化不良、肠胃炎、腹痛腹泻", "4.9", "2,118", 35},
	{7, "林慧", "主任医师", "眼科", "干眼症、近视、白内障、视力下降", "4.9", "2,899", 50},
}
var slots = []string{"08:30", "09:30", "10:30", "11:30", "14:00", "15:00", "16:00", "17:00"}
var packages = []struct {
	Name string
	Fee  int
}{{"基础体检", 198}, {"综合体检", 398}, {"住院预交金", 500}}
var china = time.FixedZone("UTC+8", 8*3600)

func day(n int) string     { return time.Now().In(china).AddDate(0, 0, n).Format(time.DateOnly) }
func stamp(t int64) string { return time.UnixMilli(t).In(china).Format("2006-01-02 15:04") }
func future(date, slot string) bool {
	t, e := time.ParseInLocation("2006-01-02 15:04", date+" "+slot, china)
	return e == nil && t.After(time.Now())
}
func now() int64                               { return time.Now().UnixMilli() }
func keyFor(doc int, date, slot string) string { return fmt.Sprintf("%d/%s/%s", doc, date, slot) }

type Member struct {
	Name     string `json:"name"`
	Relation string `json:"relation"`
}
type Booking struct {
	ID     string `json:"id"`
	Doc    int    `json:"doc"`
	Member string `json:"member"`
	Date   string `json:"date"`
	Time   string `json:"time"`
	Status string `json:"status"`
	Proof  string `json:"proof"`
	Number int    `json:"number,omitempty"`
}
type Bill struct {
	ID     string `json:"id"`
	Title  string `json:"title"`
	Member string `json:"member"`
	Fee    int    `json:"fee"`
	Ref    string `json:"ref,omitempty"`
	Time   int64  `json:"time"`
	Status string `json:"status"`
	Proof  string `json:"proof,omitempty"`
}
type Message struct {
	Time   int64   `json:"time"`
	Text   string  `json:"text"`
	Image  *string `json:"image,omitempty"`
	Doctor bool    `json:"doctor"`
}

// The v1 transcript encoded the initial message in a different field order.
func (m Message) MarshalJSON() ([]byte, error) {
	if m.Image == nil {
		return consortium.JSON(struct {
			Text   string `json:"text"`
			Doctor bool   `json:"doctor"`
			Time   int64  `json:"time"`
		}{m.Text, m.Doctor, m.Time}), nil
	}
	type reply Message
	return consortium.JSON(reply(m)), nil
}

type Visit struct {
	ID       string    `json:"id"`
	Doc      int       `json:"doc"`
	Member   string    `json:"member"`
	Status   string    `json:"status"`
	Messages []Message `json:"messages"`
	Share    string    `json:"share,omitempty"`
	Summary  string    `json:"summary,omitempty"`
	Proof    string    `json:"proof,omitempty"`
	Rating   int       `json:"rating,omitempty"`
	Owner    string    `json:"owner,omitempty"`
	Shared   *Payload  `json:"shared,omitempty"`
}

func (v Visit) Active() bool       { return v.Status == "待接诊" || v.Status == "问诊中" }
func (v Visit) Last() Message      { return v.Messages[len(v.Messages)-1] }
func (v Visit) Transcript() string { return consortium.Hash(string(consortium.JSON(v.Messages))) }

type Payload struct {
	Kind       string `json:"kind"`
	Title      string `json:"title"`
	Member     string `json:"member"`
	Body       string `json:"body"`
	Booking    string `json:"booking,omitempty"`
	Order      string `json:"order,omitempty"`
	Visit      string `json:"visit,omitempty"`
	Doc        *int   `json:"doc,omitempty"`
	Transcript string `json:"transcript,omitempty"`
}
type Record struct {
	ID      string           `json:"id"`
	Payload Payload          `json:"payload"`
	Salt    string           `json:"salt"`
	Block   consortium.Block `json:"block"`
}
type Order struct {
	ID      string `json:"id"`
	Method  string `json:"method"`
	Time    int64  `json:"time"`
	Address string `json:"address"`
}
type Note struct {
	ID     string `json:"id,omitempty"`
	Member string `json:"member,omitempty"`
	Time   int64  `json:"time"`
	Text   string `json:"text"`
}
type Patient struct {
	Demo     bool      `json:"demo"`
	Members  []Member  `json:"members"`
	Bookings []Booking `json:"bookings"`
	Bills    []Bill    `json:"bills"`
	Visits   []Visit   `json:"visits"`
	Records  []Record  `json:"records"`
	Orders   []Order   `json:"orders"`
	Feedback []Note    `json:"feedback"`
	Metrics  []Note    `json:"metrics"`
	Read     int64     `json:"read"`
}
type State struct {
	Patient
	PublicDemo bool              `json:"publicDemo"`
	Busy       []string          `json:"busy"`
	Network    consortium.Status `json:"network"`
	Physician  bool              `json:"physician,omitempty"`
	DocID      int               `json:"docId"`
}

func (u *Patient) Visit(id string) *Visit {
	for i, v := range u.Visits {
		if v.ID == id {
			return &u.Visits[i]
		}
	}
	return nil
}
func (u *Patient) Record(id string) *Record {
	for i, r := range u.Records {
		if r.ID == id {
			return &u.Records[i]
		}
	}
	return nil
}
func (u *Patient) Booking(id string) *Booking {
	for i, b := range u.Bookings {
		if b.ID == id {
			return &u.Bookings[i]
		}
	}
	return nil
}
func (u *Patient) Bill(id string) *Bill {
	for i, b := range u.Bills {
		if b.ID == id {
			return &u.Bills[i]
		}
	}
	return nil
}
func (u *Patient) Fee(id string) *Bill {
	for i, b := range u.Bills {
		if b.Ref == id {
			return &u.Bills[i]
		}
	}
	return nil
}
func (u *Patient) Ordered(id string) bool {
	return slices.ContainsFunc(u.Orders, func(o Order) bool { return o.ID == id })
}
func (u *Patient) HasMember(name string) bool {
	return slices.ContainsFunc(u.Members, func(m Member) bool { return m.Name == name })
}
func (u *Patient) BusySlots() []string {
	out := []string{}
	for _, b := range u.Bookings {
		if b.Status != "已取消" && b.Date >= day(0) {
			out = append(out, keyFor(b.Doc, b.Date, b.Time))
		}
	}
	return out
}

type Input struct {
	Doc                                                                                                                           *int
	Item                                                                                                                          *int
	Rating                                                                                                                        int
	AsDoctor                                                                                                                      bool
	Account, Password, Name, Key, Owner, Member, Relation, ID, Date, Time, Text, Share, Image, Title, RX, Method, Address, Number string
}

func (a Input) validDoc() bool { return a.Doc != nil && *a.Doc >= 0 && *a.Doc < len(doctors) }
func decodePatient(data []byte) (Patient, error) {
	var u Patient
	err := json.Unmarshal(data, &u)
	return u, err
}
