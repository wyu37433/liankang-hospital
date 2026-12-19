package main

import (
	"net"
	"net/http"
	"strconv"
	"time"
)

// Preferences live in this browser, independently of the medical record.
type soundPanel struct {
	CSRF           string
	Effects, Music bool
	Offset         string
	Preview        string
}

func cookieValue(r *http.Request, name string) string {
	if c, err := r.Cookie(name); err == nil {
		return c.Value
	}
	return ""
}

func setSoundCookie(w http.ResponseWriter, r *http.Request, name, value string, seconds int) {
	host, _, _ := net.SplitHostPort(r.RemoteAddr)
	secure := r.TLS != nil || (net.ParseIP(host).IsLoopback() && r.Header.Get("X-Forwarded-Proto") == "https")
	http.SetCookie(w, &http.Cookie{
		Name: name, Value: value, Path: env("COOKIE_PATH", "/"), MaxAge: seconds,
		HttpOnly: true, Secure: secure, SameSite: http.SameSiteStrictMode,
	})
}

func effectsOn(r *http.Request) bool {
	return cookieValue(r, "lk_effects") != "off"
}

// The panel is a separate same-origin document. Changing preferences never
// submits the patient form, navigates the parent, or touches the ledger.
func serveSound(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	token := cookieValue(r, "lk")
	if token == "" {
		http.Error(w, "请刷新页面后重试", http.StatusUnauthorized)
		return
	}
	musicName := "lk_music"
	if r.URL.Query().Get("desk") == "1" {
		// The demo doctor's second window should not start a second copy.
		musicName = "lk_music_desk"
	}
	started, _ := strconv.ParseInt(cookieValue(r, musicName), 10, 64)
	now := time.Now().UnixMilli()
	p := soundPanel{CSRF: csrf(token), Effects: effectsOn(r), Music: started > 0 && started <= now && now-started < 86400000}
	if r.Method == http.MethodPost {
		r.Body = http.MaxBytesReader(w, r.Body, 2048)
		if r.ParseForm() != nil || r.PostForm.Get("csrf") != p.CSRF {
			http.Error(w, "请刷新页面后重试", http.StatusForbidden)
			return
		}
		switch action := r.PostForm.Get("action"); action {
		case "effects-on":
			p.Effects = true
			p.Preview = "tap"
			setSoundCookie(w, r, "lk_effects", "", -1)
		case "effects-off", "mute":
			p.Effects = false
			setSoundCookie(w, r, "lk_effects", "off", 86400*365)
			if action == "mute" {
				p.Music = false
				setSoundCookie(w, r, "lk_music", "", -1)
				setSoundCookie(w, r, "lk_music_desk", "", -1)
			}
		case "music-on":
			p.Music = true
			started = now
			setSoundCookie(w, r, musicName, strconv.FormatInt(started, 10), 86400)
		case "music-off":
			p.Music = false
			setSoundCookie(w, r, musicName, "", -1)
		case "navigate", "hover-chat", "success":
			if p.Effects {
				p.Preview = action
			}
		default:
			http.Error(w, "未知声音设置", http.StatusBadRequest)
			return
		}
	}
	if p.Music {
		// The bundled track is exactly 96 seconds before encoder padding.
		p.Offset = strconv.FormatFloat(float64((now-started)%96000)/1000, 'f', 3, 64)
	}
	render(w, http.StatusOK, "sound-panel", p)
}

func actionCue(op string) string {
	switch op {
	case "send":
		return "hover-chat"
	case "close", "logout":
		return "close"
	case "read", "share", "accept", "login", "physician":
		return "tap"
	case "book", "queue", "pay", "cancel", "consult", "report", "finish", "register", "order", "package", "feedback", "metric", "member", "review":
		return "success"
	}
	return ""
}

// Success feedback is one-shot and only follows a committed operation, even
// when a URL with a done parameter is bookmarked or reloaded.
func soundForPage(w http.ResponseWriter, r *http.Request, v *View) string {
	if !effectsOn(r) || r.Method != http.MethodGet || cookieValue(r, "lk") == "" {
		return ""
	}
	q := r.URL.Query()
	if op := q.Get("done"); op != "" {
		cue := actionCue(op)
		if cue != "" && cookieValue(r, "lk_cue") == op {
			setSoundCookie(w, r, "lk_cue", "", -1)
			return cue
		}
		return ""
	}
	// Do not autoplay on initial visits, refreshes or automatic frame loads.
	if r.Header.Get("Sec-Fetch-Site") != "same-origin" || r.Header.Get("Sec-Fetch-User") != "?1" || r.Header.Get("Cache-Control") != "" {
		return ""
	}
	if v.Check != nil {
		if v.Check.OK {
			return "success"
		}
		return "close"
	}
	if q.Has("tab") || q.Has("date") {
		return "tap"
	}
	if v.Query != "" {
		return "hover-glide"
	}
	switch v.Page {
	case "预约挂号", "我的预约", "体检预约":
		return "hover-date"
	case "在线问诊", "我的问诊", "诊聊", "医生工作台":
		return "hover-chat"
	case "电子票据", "在线缴费", "住院服务":
		return "hover-coin"
	case "电子处方", "就诊人管理", "账号":
		return "hover-join"
	case "健康记录", "健康科普":
		return "hover-pulse"
	case "消息中心":
		return "hover-bell"
	case "联盟链存证":
		return "hover-check"
	case "报告查询", "健康档案", "电子病历":
		return "hover-page"
	case "选择时段", "医生详情", "发起问诊", "凭证详情":
		return "open"
	case "首页":
		return "close"
	}
	return "navigate"
}
