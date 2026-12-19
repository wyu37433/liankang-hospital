package main

import (
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"

	"liankang/internal/consortium"
)

func TestSoundControls(t *testing.T) {
	const path = "/liankang-hospital/"
	t.Setenv("COOKIE_PATH", path)
	h := start(t, t.TempDir(), "").handler()
	jar, _ := cookiejar.New(nil)
	base, _ := url.Parse("https://example.org" + path)
	request := func(target, body string, code int) *httptest.ResponseRecorder {
		t.Helper()
		method := "GET"
		if body != "" {
			method = "POST"
		}
		req := httptest.NewRequest(method, "https://example.org/"+target, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		for _, c := range jar.Cookies(base) {
			req.AddCookie(c)
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, req)
		if w.Code != code {
			t.Fatalf("%s: got %d, want %d", target, w.Code, code)
		}
		if strings.Contains(w.Body.String(), "<script") || !strings.Contains(w.Header().Get("Content-Security-Policy"), "script-src 'none'") {
			t.Fatal("script policy")
		}
		cookies := w.Result().Cookies()
		for _, c := range cookies {
			if c.Path != path || !c.HttpOnly || !c.Secure {
				t.Fatalf("insecure cookie %s", c.Name)
			}
		}
		jar.SetCookies(base, cookies)
		return w
	}
	request("sound", "", 401)
	home := request("", "", 200)
	if strings.Contains(home.Body.String(), "action-cue") || !strings.Contains(home.Body.String(), "sound-trigger") {
		t.Fatal("unexpected first visit")
	}
	token := home.Result().Cookies()[0].Value
	form := "csrf=" + csrf(token) + "&"
	request("sound", "action=music-on", 403)
	request("sound", form+"action=unknown", 400)
	check := func(w *httptest.ResponseRecorder, part string, want bool) {
		t.Helper()
		if strings.Contains(w.Body.String(), part) != want {
			t.Fatalf("expected %q present=%t", part, want)
		}
	}
	check(request("sound", form+"action=success", 200), "success.mp3", true)
	check(request("sound", form+"action=music-on", 200), "garden.mp3#t=", true)
	check(request("sound?desk=1", "", 200), "garden.mp3", false)
	check(request("sound", form+"action=effects-off", 200), "garden.mp3", true)
	check(request("sound", form+"action=success", 200), "success.mp3", false)
	check(request("sound", form+"action=mute", 200), "<audio", false)
	check(request("sound", "", 200), "已静音", true)
	const member = "op=member&relation=other&name="
	muted := request("", form+member+"first", 303)
	check(request(muted.Header().Get("Location"), "", 200), "action-cue", false)
	check(request("sound", form+"action=effects-on", 200), "tap.mp3", true)
	request("", form+member, 400)
	check(request("?done=member", "", 200), "action-cue", false)
	ok := request("", form+member+"second", 303)
	target := ok.Header().Get("Location")
	check(request("?done=book", "", 200), "action-cue", false)
	check(request(target, "", 200), "success.mp3", true)
	check(request(target, "", 200), "action-cue", false)
}

func TestNavigationSounds(t *testing.T) {
	r := httptest.NewRequest("GET", "/", nil)
	w := httptest.NewRecorder()
	v := &View{Page: "预约挂号"}
	want := func(cue string) {
		t.Helper()
		if got := soundForPage(w, r, v); got != cue {
			t.Errorf("got %q, want %q", got, cue)
		}
	}
	r.Header.Set("Sec-Fetch-Site", "same-origin")
	r.Header.Set("Sec-Fetch-User", "?1")
	want("")
	r.AddCookie(&http.Cookie{Name: "lk", Value: "session"})
	want("hover-date")
	v.Check = &consortium.Result{}
	want("close")
	v.Check.OK = true
	want("success")
	r.Header.Set("Cache-Control", "max-age=0")
	want("")
	r.Header.Del("Cache-Control")
	r.Header.Del("Sec-Fetch-User")
	want("")
	r.Header.Set("Sec-Fetch-User", "?1")
	r.AddCookie(&http.Cookie{Name: "lk_effects", Value: "off"})
	want("")
}
