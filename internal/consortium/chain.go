// Package consortium simulates a permissioned network on one SQLite connection.
// The caller owns the transaction that couples its business data to the replicas.
package consortium

import (
	"bytes"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"crypto/x509"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"
)

const Quorum = 2

var members = [...]string{"hospital", "lab", "pharmacy"}
var genesis = strings.Repeat("0", 64)
var ErrQuorum = errors.New("联盟链在线节点不足，业务和存证均未提交")

type Block struct {
	Height int               `json:"height"`
	Prev   string            `json:"prev"`
	Time   int64             `json:"time"`
	Digest string            `json:"digest"`
	ID     string            `json:"id"`
	Votes  map[string]string `json:"votes"`
}
type Keys map[string]string
type Status struct {
	Height int     `json:"height"`
	Nodes  [3]bool `json:"nodes"`
	Keys   Keys    `json:"keys"`
}
type Result struct {
	OK         bool    `json:"ok"`
	Copies     [3]bool `json:"copies"`
	Transcript *bool   `json:"transcript,omitempty"`
}
type Chain struct {
	private map[string]ed25519.PrivateKey
	public  Keys
	online  [3]bool
}

// JSON preserves the v1 encoding of strings and ordered struct fields.
func JSON(v any) []byte {
	var buf bytes.Buffer
	e := json.NewEncoder(&buf)
	e.SetEscapeHTML(false)
	if err := e.Encode(v); err != nil {
		panic(err)
	}
	return bytes.TrimSuffix(buf.Bytes(), []byte("\n"))
}
func Hash(s string) string { sum := sha256.Sum256([]byte(s)); return hex.EncodeToString(sum[:]) }
func Random() string       { var b [32]byte; rand.Read(b[:]); return hex.EncodeToString(b[:]) }
func (b Block) hash() string {
	return Hash(string(JSON([]any{"lk-demo-v1", b.Height, b.Prev, b.Time, b.Digest})))
}
func (b Block) follows(tip Block) bool {
	return b.Height == tip.Height+1 && b.Prev == tip.ID && b.ID == b.hash()
}
func digest(s string) bool {
	_, err := hex.DecodeString(s)
	return len(s) == 64 && strings.ToLower(s) == s && err == nil
}
func (b Block) certified(keys Keys) bool {
	if b.Height < 1 || !digest(b.Prev) || !digest(b.Digest) || b.ID != b.hash() {
		return false
	}
	seen := map[string]bool{}
	for _, name := range members {
		p, _ := pem.Decode([]byte(keys[name]))
		if p == nil {
			continue
		}
		v, err := x509.ParsePKIXPublicKey(p.Bytes)
		key, ok := v.(ed25519.PublicKey)
		sig, e := base64.StdEncoding.DecodeString(b.Votes[name])
		if ok && err == nil && e == nil && ed25519.Verify(key, []byte(b.ID), sig) {
			seen[string(key)] = true
		}
	}
	return len(seen) >= Quorum
}

func VerifyProof(b Block, salt string, payload any, keys Keys) bool {
	return digest(salt) && b.Digest == Hash(salt+string(JSON(payload))) && b.certified(keys)
}

func identity(path string) (ed25519.PrivateKey, error) {
	buf, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		if _, e := os.Stat(strings.TrimSuffix(path, ".key") + ".sqlite"); e == nil {
			return nil, fmt.Errorf("已有节点副本，请恢复原密钥 %s", path)
		}
		_, key, err := ed25519.GenerateKey(rand.Reader)
		if err != nil {
			return nil, err
		}
		der, err := x509.MarshalPKCS8PrivateKey(key)
		if err != nil {
			return nil, err
		}
		buf = pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: der})
		err = os.WriteFile(path, buf, 0600)
		return key, err
	}
	if err != nil {
		return nil, err
	}
	block, _ := pem.Decode(buf)
	if block == nil {
		return nil, fmt.Errorf("无效节点密钥 %s", path)
	}
	v, err := x509.ParsePKCS8PrivateKey(block.Bytes)
	key, ok := v.(ed25519.PrivateKey)
	if err != nil || !ok {
		return nil, fmt.Errorf("无效 Ed25519 密钥 %s", path)
	}
	return key, nil
}

// Open attaches only fixed schema names. Rollback journals allow SQLite to
// atomically commit app.sqlite and all online replica files together.
func Open(tx *sql.Tx, dir, offline string) (*Chain, error) {
	c := &Chain{private: make(map[string]ed25519.PrivateKey), public: Keys{}}
	if _, err := tx.Exec("CREATE TABLE IF NOT EXISTS ledger(h INTEGER PRIMARY KEY,block TEXT); CREATE TABLE IF NOT EXISTS pending(h INTEGER PRIMARY KEY,block TEXT)"); err != nil {
		return nil, err
	}
	for i, n := range members {
		key, err := identity(filepath.Join(dir, n+".key"))
		if err != nil {
			return nil, err
		}
		der, err := x509.MarshalPKIXPublicKey(key.Public())
		if err != nil {
			return nil, err
		}
		c.private[n] = key
		c.public[n] = string(pem.EncodeToMemory(&pem.Block{Type: "PUBLIC KEY", Bytes: der}))
		c.online[i] = true
	}
	for _, name := range strings.Split(offline, ",") {
		name = strings.TrimSpace(name)
		if name == "" {
			continue
		}
		if c.private[name] == nil {
			return nil, fmt.Errorf("未知离线节点 %q", name)
		}
		for i, n := range members {
			if n == name {
				c.online[i] = false
			}
		}
	}
	blocks, err := c.history(tx)
	if err != nil {
		return nil, err
	}
	for i, n := range members {
		if !c.online[i] {
			continue
		}
		if _, err = tx.Exec("ATTACH DATABASE ? AS "+n, filepath.Join(dir, n+".sqlite")); err != nil {
			return nil, err
		}
		var mode string
		if err = tx.QueryRow("PRAGMA " + n + ".journal_mode").Scan(&mode); err != nil {
			return nil, err
		}
		if mode != "delete" && mode != "truncate" && mode != "persist" {
			return nil, fmt.Errorf("%s 副本需要 SQLite 回滚日志模式", n)
		}
		if _, err = tx.Exec("CREATE TABLE IF NOT EXISTS " + n + ".blocks(h INTEGER PRIMARY KEY,body TEXT); CREATE TABLE IF NOT EXISTS " + n + ".votes(h INTEGER PRIMARY KEY,id TEXT)"); err != nil {
			return nil, err
		}
		if err = c.sync(tx, n, blocks); err != nil {
			return nil, err
		}
	}
	// Older installations could leave a signed proposal between steps.
	var raw string
	err = tx.QueryRow("SELECT block FROM pending").Scan(&raw)
	if err == nil {
		var b Block
		if err = json.Unmarshal([]byte(raw), &b); err != nil {
			return nil, err
		}
		if _, err = c.commit(tx, b); err != nil {
			return nil, err
		}
		if _, err = tx.Exec("DELETE FROM pending WHERE h=?", b.Height); err != nil {
			return nil, err
		}
	} else if !errors.Is(err, sql.ErrNoRows) {
		return nil, err
	}
	return c, nil
}

func (c *Chain) history(tx *sql.Tx) ([]Block, error) {
	rows, err := tx.Query("SELECT h,block FROM ledger ORDER BY h")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	blocks := []Block{{ID: genesis}}
	for rows.Next() {
		var h int
		var raw string
		var b Block
		if err = rows.Scan(&h, &raw); err != nil {
			return nil, err
		}
		if json.Unmarshal([]byte(raw), &b) != nil || h != b.Height || !b.follows(blocks[len(blocks)-1]) || !b.certified(c.public) {
			return nil, fmt.Errorf("主账本区块 %d 校验失败", h)
		}
		blocks = append(blocks, b)
	}
	return blocks, rows.Err()
}
func (c *Chain) sync(tx *sql.Tx, n string, blocks []Block) error {
	rows, err := tx.Query("SELECT h,body FROM " + n + ".blocks ORDER BY h")
	if err != nil {
		return err
	}
	defer rows.Close()
	next := 1
	for rows.Next() {
		var h int
		var raw string
		var b Block
		if err = rows.Scan(&h, &raw); err != nil {
			return err
		}
		if h != next || h >= len(blocks) || json.Unmarshal([]byte(raw), &b) != nil || b.ID != blocks[h].ID || !b.certified(c.public) {
			return fmt.Errorf("%s 副本区块 %d 校验失败", n, h)
		}
		next++
	}
	if err = rows.Err(); err != nil {
		return err
	}
	for _, b := range blocks[next:] {
		if _, err = tx.Exec("INSERT INTO "+n+".blocks VALUES(?,?)", b.Height, string(JSON(b))); err != nil {
			return err
		}
	}
	return nil
}
func tip(tx *sql.Tx, table, col string) (Block, error) {
	var raw string
	var b Block
	err := tx.QueryRow("SELECT " + col + " FROM " + table + " ORDER BY h DESC LIMIT 1").Scan(&raw)
	if errors.Is(err, sql.ErrNoRows) {
		return Block{ID: genesis}, nil
	}
	if err != nil {
		return b, err
	}
	err = json.Unmarshal([]byte(raw), &b)
	return b, err
}
func (c *Chain) Status(tx *sql.Tx) (Status, error) {
	last, err := tip(tx, "ledger", "block")
	return Status{last.Height, c.online, c.public}, err
}
func (c *Chain) Keys() Keys { return c.public }

// Put is the consortium function called for each business record. Only the
// salted commitment reaches the simulated validators.
func (c *Chain) Put(tx *sql.Tx, payload any) (Block, string, error) {
	last, err := tip(tx, "ledger", "block")
	if err != nil {
		return Block{}, "", err
	}
	salt := Random()
	b := Block{Height: last.Height + 1, Prev: last.ID, Time: time.Now().UnixMilli(), Digest: Hash(salt + string(JSON(payload)))}
	b.ID = b.hash()
	b, err = c.commit(tx, b)
	return b, salt, err
}
func (c *Chain) commit(tx *sql.Tx, b Block) (Block, error) {
	last, err := tip(tx, "ledger", "block")
	if err != nil {
		return Block{}, err
	}
	if !b.follows(last) || !digest(b.Digest) || (last.Height > 0 && !last.certified(c.public)) {
		return Block{}, errors.New("无效区块提案")
	}
	b.Votes = map[string]string{}
	for i, n := range members {
		if !c.online[i] {
			continue
		}
		t, err := tip(tx, n+".blocks", "body")
		if err != nil {
			return Block{}, err
		}
		if !b.follows(t) || (t.Height > 0 && !t.certified(c.public)) {
			return Block{}, fmt.Errorf("%s 副本不同步", n)
		}
		if _, err = tx.Exec("INSERT OR IGNORE INTO "+n+".votes VALUES(?,?)", b.Height, b.ID); err != nil {
			return Block{}, err
		}
		var locked string
		if err = tx.QueryRow("SELECT id FROM "+n+".votes WHERE h=?", b.Height).Scan(&locked); err != nil {
			return Block{}, err
		}
		if locked == b.ID {
			b.Votes[n] = base64.StdEncoding.EncodeToString(ed25519.Sign(c.private[n], []byte(b.ID)))
		}
	}
	if !b.certified(c.public) {
		return Block{}, ErrQuorum
	}
	raw := string(JSON(b))
	if _, err = tx.Exec("INSERT INTO ledger VALUES(?,?)", b.Height, raw); err != nil {
		return Block{}, err
	}
	for i, n := range members {
		if c.online[i] {
			if _, err = tx.Exec("INSERT INTO "+n+".blocks VALUES(?,?)", b.Height, raw); err != nil {
				return Block{}, err
			}
		}
	}
	return b, nil
}
func (c *Chain) Verify(tx *sql.Tx, b Block, salt string, payload any) Result {
	check := func(table, col string) bool {
		var raw string
		var saved Block
		err := tx.QueryRow("SELECT "+col+" FROM "+table+" WHERE h=?", b.Height).Scan(&raw)
		return err == nil && json.Unmarshal([]byte(raw), &saved) == nil && saved.ID == b.ID && saved.certified(c.public)
	}
	var result Result
	count := 0
	for i, n := range members {
		result.Copies[i] = c.online[i] && check(n+".blocks", "body")
		if result.Copies[i] {
			count++
		}
	}
	result.OK = count >= Quorum && check("ledger", "block") && VerifyProof(b, salt, payload, c.public)
	return result
}
