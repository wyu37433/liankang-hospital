package main

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/subtle"
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"golang.org/x/crypto/scrypt"
	"liankang/internal/consortium"
	_ "modernc.org/sqlite"
)

type problem string

func (p problem) Error() string { return string(p) }

const invalid problem = "请检查必填内容、权限和当前状态"
const expired problem = "登录过期，请刷新页面"

type limit struct {
	until int64
	count int
}
type App struct {
	db         *sql.DB
	conn       *sql.Conn // SQLite ATTACH is connection scoped.
	mu         sync.Mutex
	chain      *consortium.Chain
	storage    cipher.AEAD
	doctorKeys []string
	public     bool
	limits     map[string]limit
}
type request struct {
	*App
	tx           *sql.Tx
	owner, token string
}

func secret(dir, name string) (string, error) {
	path := filepath.Join(dir, name)
	data, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		key := consortium.Random()
		return key, os.WriteFile(path, []byte(key), 0600)
	}
	if err != nil {
		return "", err
	}
	key := strings.TrimSpace(string(data))
	if len(key) != 64 {
		return "", fmt.Errorf("无效密钥文件 %s", name)
	}
	return key, nil
}
func openApp(dir, offline string, public bool) (*App, error) {
	if err := os.MkdirAll(dir, 0700); err != nil {
		return nil, err
	}
	// A missing storage key cannot be replaced without losing access to existing records.
	if info, e := os.Stat(filepath.Join(dir, "app.sqlite")); e == nil && info.Size() > 0 {
		if _, err := os.Stat(filepath.Join(dir, "storage.key")); err != nil {
			return nil, fmt.Errorf("已有业务库，请恢复原 storage.key: %w", err)
		}
	}
	key, err := secret(dir, "storage.key")
	if err != nil {
		return nil, err
	}
	raw, err := hex.DecodeString(key)
	if err != nil {
		return nil, err
	}
	block, err := aes.NewCipher(raw)
	if err != nil {
		return nil, err
	}
	storage, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	a := &App{storage: storage, public: public, limits: map[string]limit{}}
	for i := range doctors {
		key, err := secret(dir, fmt.Sprintf("doctor-%d.key", i))
		if err != nil {
			return nil, err
		}
		a.doctorKeys = append(a.doctorKeys, key)
	}
	a.db, err = sql.Open("sqlite", filepath.Join(dir, "app.sqlite"))
	if err != nil {
		return nil, err
	}
	ok := false
	defer func() {
		if !ok {
			a.Close()
		}
	}()
	ctx := context.Background()
	a.conn, err = a.db.Conn(ctx)
	if err != nil {
		return nil, err
	}
	if _, err = a.conn.ExecContext(ctx, `PRAGMA journal_mode=DELETE;
 CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,account TEXT UNIQUE,salt TEXT,password BLOB,state BLOB);
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,owner TEXT,expires INTEGER);`); err != nil {
		return nil, err
	}
	tx, err := a.conn.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	a.chain, err = consortium.Open(tx, dir, offline)
	if err != nil {
		return nil, err
	}
	if err = tx.Commit(); err != nil {
		return nil, err
	}
	if err = os.WriteFile(filepath.Join(dir, "public-keys.json"), consortium.JSON(a.chain.Keys()), 0600); err != nil {
		return nil, err
	}
	ok = true
	return a, nil
}
func (a *App) Close() {
	if a.conn != nil {
		a.conn.Close()
	}
	a.db.Close()
}

// Keep the existing nonce | tag | ciphertext envelope.
func (a *App) seal(data []byte) []byte {
	iv := make([]byte, a.storage.NonceSize())
	rand.Read(iv)
	body := a.storage.Seal(nil, iv, data, nil)
	n := len(body) - a.storage.Overhead()
	return append(append(iv, body[n:]...), body[:n]...)
}
func (a *App) decrypt(buf []byte) (Patient, error) {
	n := a.storage.NonceSize()
	off := n + a.storage.Overhead()
	if len(buf) < off {
		return Patient{}, errors.New("损坏的用户数据")
	}
	body := append(append([]byte{}, buf[off:]...), buf[n:off]...)
	data, err := a.storage.Open(nil, buf[:n], body, nil)
	if err != nil {
		return Patient{}, err
	}
	return decodePatient(data)
}
func (q *request) load(id string, registeredOnly bool) (Patient, error) {
	var data []byte
	err := q.tx.QueryRow("SELECT state FROM users WHERE id=? AND (?=0 OR account IS NOT NULL)", id, registeredOnly).Scan(&data)
	if errors.Is(err, sql.ErrNoRows) {
		return Patient{}, invalid
	}
	if err != nil {
		return Patient{}, err
	}
	return q.decrypt(data)
}
func (q *request) registered(each func(string, Patient)) error {
	rows, err := q.tx.Query("SELECT id,state FROM users WHERE account IS NOT NULL")
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var data []byte
		if err = rows.Scan(&id, &data); err != nil {
			return err
		}
		u, err := q.decrypt(data)
		if err != nil {
			return err
		}
		each(id, u)
	}
	return rows.Err()
}
func (q *request) busy(u *Patient) ([]string, error) {
	if u.Demo {
		return u.BusySlots(), nil
	}
	out := []string{}
	err := q.registered(func(_ string, p Patient) { out = append(out, p.BusySlots()...) })
	return out, err
}
func (q *request) doctor() (int, bool) {
	if !strings.HasPrefix(q.owner, "doc:") {
		return -1, false
	}
	id, err := strconv.Atoi(strings.TrimPrefix(q.owner, "doc:"))
	return id, err == nil && id >= 0 && id < len(doctors)
}
func (q *request) state() (*State, error) {
	s := &State{PublicDemo: q.public}
	if doc, ok := q.doctor(); ok {
		s.Physician = true
		s.DocID = doc
		s.Visits = []Visit{}
		s.Bookings = []Booking{}
		err := q.registered(func(id string, p Patient) {
			for _, v := range p.Visits {
				if v.Doc != doc {
					continue
				}
				v.Owner = id
				if r := p.Record(v.Share); r != nil && v.Active() {
					v.Shared = &r.Payload
				}
				s.Visits = append(s.Visits, v)
			}
			for _, b := range p.Bookings {
				if b.Doc == doc {
					s.Bookings = append(s.Bookings, b)
				}
			}
		})
		return s, err
	}
	var err error
	s.Patient, err = q.load(q.owner, false)
	if err != nil {
		return nil, err
	}
	s.Busy, err = q.busy(&s.Patient)
	if err != nil {
		return nil, err
	}
	s.Network, err = q.chain.Status(q.tx)
	return s, err
}
func (a *App) rate(k string, n int) error {
	l := a.limits[k]
	if l.until <= now() {
		l = limit{until: now() + 60000}
	}
	l.count++
	a.limits[k] = l
	if l.count > n {
		return problem("操作频繁，请稍后重试")
	}
	return nil
}
func (q *request) rotate(old, id string) error {
	if _, err := q.tx.Exec("DELETE FROM sessions WHERE token=? OR expires<=?", consortium.Hash(old), now()); err != nil {
		return err
	}
	q.owner = id
	q.token = consortium.Random()
	if _, err := q.tx.Exec("INSERT INTO sessions VALUES(?,?,?)", consortium.Hash(q.token), id, time.Now().Add(24*time.Hour).UnixMilli()); err != nil {
		return err
	}
	// Link the new visitor before removing demo users without a live session.
	if q.public {
		_, err := q.tx.Exec("DELETE FROM users WHERE account IS NULL AND NOT EXISTS (SELECT 1 FROM sessions WHERE owner=users.id)")
		return err
	}
	return nil
}
func (q *request) authenticate(op, old string, a Input) error {
	if q.public && op != "init" {
		return problem("公开演示仅开放虚构会话")
	}
	id := uuid.NewString()
	switch op {
	case "physician":
		if !a.validDoc() || subtle.ConstantTimeCompare([]byte(a.Key), []byte(q.doctorKeys[*a.Doc])) != 1 {
			return problem("医生密钥错误")
		}
		id = "doc:" + strconv.Itoa(*a.Doc)
	case "register", "login":
		if !valid(a.Account, 60) || !valid(a.Password, 128) || len([]rune(a.Password)) < 8 {
			return problem("请输入账号和至少 8 位密码")
		}
		acct := consortium.Hash(a.Account)
		var stored []byte
		var found, salt string
		err := q.tx.QueryRow("SELECT id,salt,password FROM users WHERE account=?", acct).Scan(&found, &salt, &stored)
		if errors.Is(err, sql.ErrNoRows) {
			salt = uuid.NewString()
		} else if err != nil {
			return err
		}
		hash, err := scrypt.Key([]byte(a.Password), []byte(salt), 16384, 8, 1, 64)
		if err != nil {
			return err
		}
		if op == "login" {
			if found == "" || subtle.ConstantTimeCompare(hash, stored) != 1 {
				return problem("账号或密码错误")
			}
			id = found
		} else {
			if found != "" {
				return problem("账号已存在")
			}
			if !valid(a.Name, 16) {
				return invalid
			}
			u := newPatient(a.Name, false)
			if _, err = q.tx.Exec("INSERT INTO users VALUES(?,?,?,?,?)", id, acct, salt, hash, q.seal(consortium.JSON(u))); err != nil {
				return err
			}
		}
	case "init", "logout":
		u := newPatient("林晓雨", true)
		if err := q.seed(&u); err != nil {
			return err
		}
		if _, err := q.tx.Exec("INSERT INTO users(id,state) VALUES(?,?)", id, q.seal(consortium.JSON(u))); err != nil {
			return err
		}
	default:
		return invalid
	}
	return q.rotate(old, id)
}

func (a *App) run(ctx context.Context, op, token, ip string, in Input) (any, string, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	tx, err := a.conn.BeginTx(ctx, nil)
	if err != nil {
		return nil, "", err
	}
	defer tx.Rollback()
	q := &request{App: a, tx: tx}
	err = tx.QueryRow("SELECT owner FROM sessions WHERE token=? AND expires>?", consortium.Hash(token), now()).Scan(&q.owner)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return nil, "", err
	}
	var out any
	if op == "login" || op == "register" || op == "logout" || op == "physician" || (op == "init" && q.owner == "") {
		if err = a.rate("auth:"+ip, 35); err != nil {
			return nil, "", err
		}
		if err = q.authenticate(op, token, in); err != nil {
			return nil, "", err
		}
	} else if q.owner == "" {
		return nil, "", expired
	} else if op != "init" {
		if err = a.rate(q.owner, 150); err != nil {
			return nil, "", err
		}
		if a.public {
			if err = a.rate("write:"+ip, 120); err != nil {
				return nil, "", err
			}
		}
		out, err = q.apply(op, in)
		if err != nil {
			return nil, "", err
		}
	}
	if out == nil {
		out, err = q.state()
		if err != nil {
			return nil, "", err
		}
	}
	if err = tx.Commit(); err != nil {
		return nil, "", err
	}
	return out, q.token, nil
}
