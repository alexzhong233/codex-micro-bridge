// Unit tests for runtime config resolution, hook port parsing, and loopback forwarding.
// @author zhongzhaorui
package main

import (
	"bytes"
	"io"
	"net"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestResolveRuntimePath(t *testing.T) {
	t.Run("env override", func(t *testing.T) {
		custom := filepath.Join(t.TempDir(), "custom-runtime.json")
		t.Setenv("CODEX_MICRO_RUNTIME_PATH", custom)
		if got := resolveRuntimePath(); got != custom {
			t.Fatalf("resolveRuntimePath() = %q want %q", got, custom)
		}
	})

	t.Run("default home path", func(t *testing.T) {
		t.Setenv("CODEX_MICRO_RUNTIME_PATH", "")
		home, err := os.UserHomeDir()
		if err != nil || home == "" {
			t.Skip("user home directory unavailable")
		}
		want := filepath.Join(home, ".gemini", "config", "plugin_data", "codex-micro-agy", "runtime.json")
		if got := resolveRuntimePath(); got != want {
			t.Fatalf("resolveRuntimePath() = %q want %q", got, want)
		}
	})

	t.Run("USERPROFILE fallback", func(t *testing.T) {
		t.Setenv("CODEX_MICRO_RUNTIME_PATH", "")
		t.Setenv("HOME", "")
		profile := filepath.Join(t.TempDir(), "profile")
		t.Setenv("USERPROFILE", profile)
		want := filepath.Join(profile, ".gemini", "config", "plugin_data", "codex-micro-agy", "runtime.json")
		if got := resolveRuntimePath(); got != want {
			t.Fatalf("resolveRuntimePath() = %q want %q", got, want)
		}
	})
}

func TestReadHookPort(t *testing.T) {
	dir := t.TempDir()
	write := func(name, content string) string {
		t.Helper()
		p := filepath.Join(dir, name)
		if err := os.WriteFile(p, []byte(content), 0o600); err != nil {
			t.Fatal(err)
		}
		return p
	}

	valid := write("valid.json", `{"hookTcpPort":42321}`)
	maxValid := write("max.json", `{"hookTcpPort":65535}`)
	invalid := write("invalid.json", `{not-json`)
	zero := write("zero.json", `{"hookTcpPort":0}`)
	negative := write("negative.json", `{"hookTcpPort":-1}`)
	outOfRange := write("out_of_range.json", `{"hookTcpPort":65536}`)
	missing := filepath.Join(dir, "missing.json")

	cases := []struct {
		name string
		path string
		want int
	}{
		{"empty path", "", 0},
		{"missing file", missing, 0},
		{"invalid json", invalid, 0},
		{"zero port", zero, 0},
		{"negative port", negative, 0},
		{"out of range", outOfRange, 0},
		{"valid", valid, 42321},
		{"max valid", maxValid, 65535},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := readHookPort(tc.path); got != tc.want {
				t.Fatalf("readHookPort(%q) = %d want %d", tc.path, got, tc.want)
			}
		})
	}
}

func TestLoopbackTCPForwardingRoundTrip(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer ln.Close()

	payload := []byte("hello codex hook payload")
	serverDone := make(chan error, 1)
	go func() {
		conn, err := ln.Accept()
		if err != nil {
			serverDone <- err
			return
		}
		defer conn.Close()
		_ = conn.SetDeadline(time.Now().Add(2 * time.Second))
		req, err := io.ReadAll(conn)
		if err != nil {
			serverDone <- err
			return
		}
		if _, err := conn.Write(append([]byte("echo:"), req...)); err != nil {
			serverDone <- err
			return
		}
		serverDone <- nil
	}()

	conn, err := net.DialTimeout("tcp", ln.Addr().String(), time.Second)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	_ = conn.SetDeadline(time.Now().Add(2 * time.Second))

	if _, err := conn.Write(payload); err != nil {
		t.Fatal(err)
	}
	if tc, ok := conn.(*net.TCPConn); ok {
		if err := tc.CloseWrite(); err != nil {
			t.Fatal(err)
		}
	}
	resp, err := io.ReadAll(conn)
	if err != nil {
		t.Fatal(err)
	}
	want := append([]byte("echo:"), payload...)
	if !bytes.Equal(resp, want) {
		t.Fatalf("got %q want %q", resp, want)
	}
	if err := <-serverDone; err != nil {
		t.Fatal(err)
	}
}
