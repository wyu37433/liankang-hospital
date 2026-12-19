package main

import (
	"bytes"
	"embed"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"mime"
	"net"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"

	"liankang/internal/consortium"
)

//go:embed public
var assets embed.FS

func env(name, fallback string) string {
	if s := os.Getenv(name); s != "" {
		return s
	}
	return fallback
}
func verifyFile(proof, keys string) error {
	data, err := os.ReadFile(proof)
	if err != nil {
		return err
	}
	var r Record
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.DisallowUnknownFields()
	if err = decoder.Decode(&r); err != nil {
		return err
	}
	if decoder.Decode(new(any)) != io.EOF {
		return errors.New("无效凭证")
	}
	data, err = os.ReadFile(keys)
	if err != nil {
		return err
	}
	var k consortium.Keys
	if err = json.Unmarshal(data, &k); err != nil {
		return err
	}
	if !consortium.VerifyProof(r.Block, r.Salt, r.Payload, k) {
		return errors.New("验证失败，请检查凭证内容、签名及可信公钥")
	}
	fmt.Printf("验证通过，区块 #%d 的内容摘要及联盟签名一致。\n", r.Block.Height)
	return nil
}
func main() {
	if len(os.Args) > 1 {
		if len(os.Args) != 4 || os.Args[1] != "verify" {
			log.Fatal("用法 hospital verify 凭证.json 公钥.json")
		}
		if err := verifyFile(os.Args[2], os.Args[3]); err != nil {
			log.Fatal(err)
		}
		return
	}
	app, err := openApp(env("DATA_DIR", "data"), os.Getenv("OFFLINE_NODES"), os.Getenv("PUBLIC_DEMO") == "1")
	if err != nil {
		log.Fatal(err)
	}
	defer app.Close()
	addr := net.JoinHostPort(env("HOST", "127.0.0.1"), env("PORT", "3000"))
	server := http.Server{Addr: addr, Handler: app.handler(), ReadTimeout: 15 * time.Second, WriteTimeout: 30 * time.Second, IdleTimeout: time.Minute}
	log.Println("链康医院 http://" + addr)
	log.Fatal(server.ListenAndServe())
}

func (a *App) handler() http.Handler {
	mux := http.NewServeMux()
	mux.Handle("GET /public/", http.FileServer(http.FS(assets)))
	mux.HandleFunc("GET /sound", serveSound)
	mux.HandleFunc("POST /sound", serveSound)
	mux.HandleFunc("GET /{$}", a.serve)
	mux.HandleFunc("POST /{$}", a.serve)
	mux.HandleFunc("POST /api/{op}", a.serve)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Content-Security-Policy", "default-src 'self'; script-src 'none'; style-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'")
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("X-Frame-Options", "SAMEORIGIN")
		h.Set("X-Content-Type-Options", "nosniff")
		mux.ServeHTTP(w, r)
	})
}

func parse(r *http.Request, api bool, token string) (Input, error) {
	var a Input
	media, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if api {
		if media != "application/json" || r.Header.Get("X-Hospital") != "1" {
			return a, invalid
		}
		dec := json.NewDecoder(r.Body)
		var payload *Input
		if dec.Decode(&payload) != nil || payload == nil || dec.Decode(new(any)) != io.EOF {
			return a, invalid
		}
		a = *payload
	} else {
		if media == "multipart/form-data" {
			if r.ParseMultipartForm(1<<20) != nil {
				return a, invalid
			}
			file, _, err := r.FormFile("photo")
			if err == nil {
				defer file.Close()
				buf, e := io.ReadAll(io.LimitReader(file, 430*1024+1))
				if e != nil || len(buf) > 430*1024 {
					return a, problem("图片不能超过 430 KB")
				}
				a.Image = "data:" + http.DetectContentType(buf) + ";base64," + base64.StdEncoding.EncodeToString(buf)
			} else if !errors.Is(err, http.ErrMissingFile) {
				return a, invalid
			}
		} else if media != "application/x-www-form-urlencoded" || r.ParseForm() != nil {
			return a, invalid
		}
		get := r.PostForm.Get
		if token == "" || get("csrf") != csrf(token) {
			return a, expired
		}
		a.ID = get("id")
		a.Name = get("name")
		a.Account = get("account")
		a.Password = get("password")
		a.Key = get("key")
		a.Owner = get("owner")
		a.Member = get("member")
		a.Relation = get("relation")
		a.Date = get("date")
		a.Time = get("time")
		a.Text = get("text")
		a.Title = get("title")
		a.Share = get("share")
		a.RX = get("rx")
		a.Method = get("method")
		a.Address = get("address")
		a.Number = get("number")
		a.AsDoctor = get("asDoctor") == "1"
		for k, p := range map[string]**int{"doc": &a.Doc, "item": &a.Item} {
			if s := get(k); s != "" {
				n, err := strconv.Atoi(s)
				if err != nil {
					return a, invalid
				}
				*p = &n
			}
		}
		a.Rating, _ = strconv.Atoi(get("rating"))
	}
	for _, p := range []*string{&a.Account, &a.Password, &a.Name, &a.Key, &a.Relation, &a.Text, &a.Title, &a.RX, &a.Address, &a.Number} {
		*p = strings.TrimSpace(*p)
	}
	return a, nil
}
func csrf(token string) string { return consortium.Hash("form:" + token) }
func fail(w http.ResponseWriter, api bool, err error) {
	status := 503
	msg := "服务暂不可用，请稍后重试"
	var p problem
	switch {
	case errors.As(err, &p):
		status = 400
		msg = p.Error()
		if p == expired {
			status = 401
		}
	case errors.Is(err, consortium.ErrQuorum):
		msg = err.Error()
	default:
		log.Println(err)
	}
	if api {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(status)
		json.NewEncoder(w).Encode(map[string]string{"error": msg})
		return
	}
	render(w, status, "error", msg)
}
func (a *App) serve(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	op := r.PathValue("op")
	api := op != ""
	token := ""
	if cookie, err := r.Cookie("lk"); err == nil {
		token = cookie.Value
	}
	var in Input
	if r.Method == "POST" {
		r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
		var err error
		in, err = parse(r, api, token)
		if err != nil {
			fail(w, api, err)
			return
		}
		if !api {
			op = r.PostForm.Get("op")
			if op == "" {
				fail(w, false, invalid)
				return
			}
		}
	} else {
		op = "init"
	}
	ip, _, _ := net.SplitHostPort(r.RemoteAddr)
	trusted := net.ParseIP(ip).IsLoopback()
	if trusted && a.public && net.ParseIP(r.Header.Get("X-Forwarded-For")) != nil {
		ip = r.Header.Get("X-Forwarded-For")
	}
	result, newToken, err := a.run(r.Context(), op, token, ip, in)
	if err != nil {
		fail(w, api, err)
		return
	}
	if newToken != "" {
		token = newToken
		http.SetCookie(w, &http.Cookie{Name: "lk", Value: token, Path: env("COOKIE_PATH", "/"), HttpOnly: true, Secure: r.TLS != nil || trusted && r.Header.Get("X-Forwarded-Proto") == "https", SameSite: http.SameSiteLaxMode, MaxAge: 86400})
	}
	if api {
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(result)
		return
	}
	if r.Method == "POST" {
		s, ok := result.(*State)
		if !ok {
			fail(w, false, invalid)
			return
		}
		// Keep the public path when the reverse proxy strips its prefix.
		// http.Redirect would turn this query-only URL into "/?…".
		if cue := actionCue(op); cue != "" && effectsOn(r) {
			setSoundCookie(w, r, "lk_cue", op, 20)
		}
		w.Header().Set("Location", destination(op, in, s))
		w.WriteHeader(http.StatusSeeOther)
		return
	}
	s := result.(*State)
	v, err := view(s, r.URL.Query(), csrf(token))
	if err != nil {
		fail(w, false, err)
		return
	}
	switch v.Page {
	case "导出公钥":
		download(w, "public-keys.json", s.Network.Keys)
		return
	case "导出凭证":
		download(w, fmt.Sprintf("record-%d.json", v.R.Block.Height), v.R)
		return
	case "消息流":
		render(w, 200, "stream", v)
		return
	case "凭证详情":
		if r.URL.Query().Has("verify") {
			result, _, err := a.run(r.Context(), "verify", token, ip, Input{ID: v.R.ID})
			if err != nil {
				fail(w, false, err)
				return
			}
			check := result.(consortium.Result)
			v.Check = &check
		}
	}
	v.Cue = soundForPage(w, r, v)
	render(w, 200, "page", v)
}
func download(w http.ResponseWriter, name string, v any) {
	w.Header().Set("Content-Disposition", `attachment; filename="`+name+`"`)
	w.Header().Set("Content-Type", "application/json")
	w.Write(consortium.JSON(v))
}
func destination(op string, in Input, s *State) string {
	pages := map[string]string{"book": "我的预约", "cancel": "我的预约", "queue": "我的预约", "pay": "在线缴费", "package": "在线缴费", "member": "就诊人管理", "metric": "健康记录", "feedback": "意见反馈", "order": "凭证详情", "read": "消息中心", "physician": "医生工作台"}
	p := url.Values{"p": {pages[op]}, "done": {op}}
	switch op {
	case "consult":
		p.Set("p", "诊聊")
		p.Set("id", s.Visits[0].ID)
	case "share", "send", "accept", "close", "review", "finish", "report":
		p.Set("p", "诊聊")
		p.Set("id", in.ID)
		if in.AsDoctor || s.Physician {
			p.Set("desk", "1")
		}
	case "order":
		p.Set("id", in.ID)
	}
	return "?" + p.Encode()
}
