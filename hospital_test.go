package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"liankang/internal/consortium"
)

func start(t *testing.T, dir, offline string) *App {
	t.Helper()
	a, err := openApp(dir, offline, false)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(a.Close)
	return a
}

type client struct {
	t     *testing.T
	app   *App
	token string
}

func (c *client) call(op string, in Input) (any, error) {
	result, token, err := c.app.run(context.Background(), op, c.token, "local", in)
	if token != "" {
		c.token = token
	}
	return result, err
}
func (c *client) ok(op string, in Input) *State {
	c.t.Helper()
	result, err := c.call(op, in)
	if err != nil {
		c.t.Fatal(op, err)
	}
	return result.(*State)
}
func (c *client) deny(op string, in Input) {
	c.t.Helper()
	if _, err := c.call(op, in); err == nil {
		c.t.Fatal("unexpected success", op)
	}
}
func (c *client) verify(id string) consortium.Result {
	c.t.Helper()
	result, err := c.call("verify", Input{ID: id})
	if err != nil {
		c.t.Fatal(err)
	}
	return result.(consortium.Result)
}

func TestAccountsChatAndProof(t *testing.T) {
	dir := t.TempDir()
	a := start(t, dir, "")
	p := client{t, a, ""}
	other := client{t, a, ""}
	doctor := client{t, a, ""}
	wrong := client{t, a, ""}
	account := Input{Account: "alice", Password: "sample-1234", Name: "甲"}
	p.ok("register", account)
	other.ok("register", Input{Account: "bob", Password: "sample-1234", Name: "乙"})
	zero, one := 0, 1
	doctor.ok("physician", Input{Doc: &zero, Key: a.doctorKeys[0]})
	wrong.ok("physician", Input{Doc: &one, Key: a.doctorKeys[1]})
	race := make(chan error, 2)
	for _, entry := range []struct {
		c    *client
		name string
	}{{&p, "甲"}, {&other, "乙"}} {
		go func() {
			_, err := entry.c.call("book", Input{Doc: &one, Member: entry.name, Date: day(2), Time: "09:30"})
			race <- err
		}()
	}
	if e1, e2 := <-race, <-race; (e1 == nil) == (e2 == nil) {
		t.Fatalf("slot race %v, %v", e1, e2)
	}
	id := p.ok("consult", Input{Doc: &zero, Member: "甲", Text: "PATIENT_SECRET <&>"}).Visits[0].ID
	v := doctor.ok("init", Input{}).Visits[0]
	if v.ID != id || len(wrong.ok("init", Input{}).Visits) != 0 {
		t.Fatal("incorrect physician view")
	}
	action := Input{ID: id, Owner: v.Owner, AsDoctor: true}
	wrong.deny("accept", action)
	p.deny("accept", action)
	other.deny("send", Input{ID: id, Text: "bad"})
	doctor.ok("accept", action)
	action.Text = "reply"
	doctor.ok("send", action)
	action.Title = "测试"
	action.Text = "report"
	doctor.ok("report", action)
	report := p.ok("init", Input{}).Records[0]
	p.ok("share", Input{ID: id, Share: report.ID})
	if doctor.ok("init", Input{}).Visits[0].Shared == nil {
		t.Fatal("missing share")
	}
	p.ok("share", Input{ID: id})
	if doctor.ok("init", Input{}).Visits[0].Shared != nil {
		t.Fatal("share not revoked")
	}
	p.ok("share", Input{ID: id, Share: report.ID})
	action.Text = "SUMMARY_SECRET"
	action.RX = "示例"
	if doctor.ok("finish", action).Visits[0].Shared != nil {
		t.Fatal("share after finish")
	}
	p.deny("send", Input{ID: id, Text: "late"})
	s := p.ok("review", Input{ID: id, Rating: 5})
	p.deny("review", Input{ID: id, Rating: 4})
	r := s.Records[1]
	if r.Payload.Kind != "电子病历" || s.Records[0].Payload.Kind != "电子处方" || len(r.Block.Votes) != 3 {
		t.Fatal("missing records")
	}
	result := p.verify(r.ID)
	if !result.OK || result.Transcript == nil || !*result.Transcript {
		t.Fatal("verification failed")
	}
	other.deny("verify", Input{ID: r.ID})

	for _, name := range []string{"app", "hospital", "lab", "pharmacy"} {
		data, err := os.ReadFile(filepath.Join(dir, name+".sqlite"))
		if err != nil {
			t.Fatal(err)
		}
		if bytes.Contains(data, []byte("_SECRET")) {
			t.Fatal("plaintext in", name)
		}
	}
	path := filepath.Join(dir, "export.json")
	keys := filepath.Join(dir, "public-keys.json")
	if err := os.WriteFile(path, consortium.JSON(r), 0600); err != nil {
		t.Fatal(err)
	}
	if err := verifyFile(path, keys); err != nil {
		t.Fatal(err)
	}
	r.Payload.Body = "篡改"
	if err := os.WriteFile(path, consortium.JSON(r), 0600); err != nil {
		t.Fatal(err)
	}
	if verifyFile(path, keys) == nil {
		t.Fatal("accepted altered document")
	}
	a.Close()
	p = client{t, start(t, dir, ""), ""}
	p.deny("login", Input{Account: "alice", Password: "incorrect"})
	fresh := p.ok("login", account)
	if fresh.Records[1].Block.ID != r.Block.ID || !p.verify(r.ID).OK {
		t.Fatal("restart")
	}
	fresh.Visits[0].Messages[0].Text = "changed"
	if _, err := p.app.conn.ExecContext(context.Background(), "UPDATE users SET state=? WHERE id=?", p.app.seal(consortium.JSON(fresh.Patient)), v.Owner); err != nil {
		t.Fatal(err)
	}
	if p.verify(r.ID).OK {
		t.Fatal("accepted changed transcript")
	}
}

func TestAtomicReplicationAndRecovery(t *testing.T) {
	dir := t.TempDir()
	a := start(t, dir, "lab")
	c := client{t, a, ""}
	s := c.ok("init", Input{})
	r := s.Records[0]
	if s.Network.Height != 5 || len(r.Block.Votes) != 2 || !c.verify(r.ID).OK {
		t.Fatal("one offline")
	}
	b := r.Block
	b.Votes = map[string]string{"hospital": b.Votes["hospital"]}
	if consortium.VerifyProof(b, r.Salt, r.Payload, s.Network.Keys) {
		t.Fatal("single vote")
	}
	a.Close()
	c.app = start(t, dir, "lab,pharmacy")
	if _, err := c.call("pay", Input{ID: s.Bills[0].ID}); !errors.Is(err, consortium.ErrQuorum) {
		t.Fatal(err)
	}
	if c.verify(r.ID).OK {
		t.Fatal("single replica")
	}
	c.app.Close()
	c.app = start(t, dir, "")
	after := c.ok("init", Input{})
	if after.Network.Height != 5 || after.Bills[0].Status != "待缴费" || c.verify(r.ID).Copies != [3]bool{true, true, true} {
		t.Fatal("recovery")
	}
	// Force failure after signatures and all INSERTs, before the patient update.
	ctx := context.Background()
	if _, err := c.app.conn.ExecContext(ctx, "CREATE TRIGGER reject BEFORE UPDATE ON users BEGIN SELECT RAISE(ABORT,'test'); END"); err != nil {
		t.Fatal(err)
	}
	c.deny("pay", Input{ID: s.Bills[0].ID})
	if _, err := c.app.conn.ExecContext(ctx, "DROP TRIGGER reject"); err != nil {
		t.Fatal(err)
	}
	if c.ok("pay", Input{ID: s.Bills[0].ID}).Network.Height != 6 {
		t.Fatal("orphan block")
	}
	if _, err := c.app.conn.ExecContext(ctx, "UPDATE lab.blocks SET body='{}' WHERE h=5"); err != nil {
		t.Fatal(err)
	}
	if c.verify(r.ID).Copies[1] {
		t.Fatal("accepted tampered replica")
	}
	c.app.Close()
	bad, err := openApp(dir, "", false)
	if err == nil {
		bad.Close()
		t.Fatal("startup ignored corruption")
	}
}

func TestV1Encoding(t *testing.T) {
	raw := `[{"text":"甲<&>","doctor":false,"time":123},{"time":124,"text":"乙","image":"","doctor":true}]`
	var chat []Message
	if err := json.Unmarshal([]byte(raw), &chat); err != nil {
		t.Fatal(err)
	}
	if got := string(consortium.JSON(chat)); got != raw {
		t.Fatal(got)
	}
	payload := `{"kind":"检查报告","title":"T","member":"甲","body":"正文","visit":"id","doc":0}`
	var p Payload
	if err := json.Unmarshal([]byte(payload), &p); err != nil || string(consortium.JSON(p)) != payload {
		t.Fatal("v1 payload")
	}
}

func TestWebAndAPI(t *testing.T) {
	a := start(t, t.TempDir(), "")
	handler := a.handler()
	var cookie *http.Cookie
	send := func(method, path, body, media string, code int) string {
		t.Helper()
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		if cookie != nil {
			req.AddCookie(cookie)
		}
		req.Header.Set("Content-Type", media)
		req.Header.Set("X-Hospital", "1")
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, req)
		if w.Code != code {
			t.Fatalf("%s %d %s", path, w.Code, w.Body)
		}
		if code == http.StatusSeeOther {
			base, _ := url.Parse("https://example.org/liankang-hospital/")
			next, err := base.Parse(w.Header().Get("Location"))
			if err != nil || next.Host != base.Host || next.Path != base.Path || next.Query().Get("p") != "就诊人管理" {
				t.Fatalf("redirect escaped public route: %v, %v", next, err)
			}
		}
		for _, c := range w.Result().Cookies() {
			if c.Name == "lk" {
				cookie = c
			}
		}
		if !strings.Contains(w.Header().Get("Content-Security-Policy"), "script-src 'none'") || strings.Contains(w.Body.String(), "<script") {
			t.Fatal("scripts")
		}
		return w.Body.String()
	}
	send("GET", "/", "", "", 200)
	for _, page := range append(slices.Clone(nav), append(slices.Clone(services), "账号", "医生详情", "选择时段", "发起问诊")...) {
		send("GET", "/?doc=0&p="+url.QueryEscape(page), "", "", 200)
	}
	const form = "application/x-www-form-urlencoded"
	const api = "application/json"
	send("POST", "/", "op=member&name=bad&relation=other", form, 401)
	send("POST", "/", "op=member&name=test&relation=other&csrf="+csrf(cookie.Value), form, 303)
	send("POST", "/api/book", `{"member":"test","doc":-1}`, api, 400)
	raw := send("POST", "/api/consult", `{"member":"test","doc":0,"text":"<script>alert(1)</script>"}`, api, 200)
	var s State
	if err := json.Unmarshal([]byte(raw), &s); err != nil {
		t.Fatal(err)
	}
	for _, p := range []string{"诊聊", "消息流"} {
		send("GET", "/?p="+url.QueryEscape(p)+"&id="+s.Visits[0].ID, "", "", 200)
	}
	send("GET", "/?p="+url.QueryEscape("凭证详情")+"&verify=1&id="+s.Records[0].ID, "", "", 200)
	a.public = true
	cookie = nil
	t.Setenv("COOKIE_PATH", "/liankang-hospital/")
	if !strings.Contains(send("GET", "/", "", "", 200), "保存在服务器") {
		t.Fatal("missing public data notice")
	}
	if cookie == nil || cookie.Path != "/liankang-hospital/" {
		t.Fatal("missing scoped demo cookie")
	}
	send("POST", "/", "op=member&name=demo&relation=test&csrf="+csrf(cookie.Value), form, 303)
	send("POST", "/api/register", `{}`, api, 400)
}

func TestBookingAndServices(t *testing.T) {
	c := client{t, start(t, t.TempDir(), ""), ""}
	u := c.ok("init", Input{})
	doc := 2
	member := u.Members[0].Name
	a := Input{Member: member, Doc: &doc, Date: day(2), Time: "10:30"}
	s := c.ok("book", a)
	c.deny("book", a)
	id := s.Bookings[0].ID
	pay := Input{ID: s.Fee(id).ID}
	s = c.ok("pay", pay)
	c.deny("pay", pay)
	c.deny("queue", Input{ID: id})
	s = c.ok("cancel", Input{ID: id})
	if s.Fee(id).Status != "已退款" || s.Records[0].Payload.Kind != "退号凭证" || !c.verify(s.Records[0].ID).OK {
		t.Fatal("refund")
	}
	c.ok("book", a)
	order := Input{ID: u.Records[3].ID, Method: "配送到家"}
	c.deny("order", order)
	order.Address = "测试地址"
	c.ok("order", order)
	c.deny("order", order)
	item := 0
	c.ok("package", Input{Item: &item, Member: member, Date: day(1)})
	item = 2
	c.ok("package", Input{Item: &item, Member: member, Number: "demo-1"})
	c.ok("metric", Input{Member: member, Text: "测试指标"})
	s = c.ok("feedback", Input{Text: "测试反馈"})
	if len(s.Metrics) != 1 || len(s.Feedback) != 1 || s.Bills[0].Fee != 500 || s.Bills[1].Fee != 198 {
		t.Fatal("services")
	}
}

func TestPendingV1Recovery(t *testing.T) {
	dir := t.TempDir()
	a := start(t, dir, "")
	c := client{t, a, ""}
	s := c.ok("init", Input{})
	// Mimic interruption in v1 after locking votes, before committing height 5.
	b := s.Records[0].Block
	b.Votes = nil
	ctx := context.Background()
	for _, stmt := range []string{
		"DELETE FROM ledger WHERE h=5",
		"DELETE FROM hospital.blocks WHERE h=5",
		"DELETE FROM lab.blocks WHERE h=5",
		"DELETE FROM pharmacy.blocks WHERE h=5",
	} {
		if _, err := a.conn.ExecContext(ctx, stmt); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := a.conn.ExecContext(ctx, "INSERT INTO pending VALUES (5,?)", string(consortium.JSON(b))); err != nil {
		t.Fatal(err)
	}
	a.Close()
	c.app = start(t, dir, "")
	if !c.verify(s.Records[0].ID).OK {
		t.Fatal("pending recovery")
	}
	s = c.ok("pay", Input{ID: s.Bills[0].ID})
	if s.Network.Height != 6 || s.Records[0].Block.Prev != b.ID {
		t.Fatal("chain after recovery")
	}
}
