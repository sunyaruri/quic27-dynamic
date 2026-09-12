package main

import (
	"context"
	"crypto/tls"
	"fmt"
	"io"
	"log"
	"net"
	"os"
	"strconv"
	"sync"
	"time"

	"github.com/quic-go/quic-go"
)

// ISP configuration
var ispConfigs = map[int]struct {
	localIP  string
	serverIP string
	server   string
	iface    string // Network interface name
	name     string
}{
	0: {"193.167.0.100", "193.167.100.100", "193.167.100.100:4242", "eth0", "ISP0"},
	1: {"193.167.4.100", "193.167.6.100", "193.167.6.100:4242", "eth1", "ISP1"},
}

func main() {
	testAll := false
	ispNum := 0

	if ispStr := os.Getenv("CLIENT_ISP"); ispStr != "" {
		if ispStr == "both" || ispStr == "all" {
			testAll = true
		} else if n, err := strconv.Atoi(ispStr); err == nil && n >= 0 && n <= 2 {
			ispNum = n
		}
	} else {
		testAll = true
	}

	if err := os.MkdirAll("/logs", 0755); err != nil {
		log.Fatalf("Failed to create logs directory: %v", err)
	}

	logFile, err := os.OpenFile("/logs/client.log", os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0644)
	if err != nil {
		log.Fatalf("Failed to open log file: %v", err)
	}
	defer logFile.Close()

	log.SetOutput(logFile)
	log.SetFlags(log.LstdFlags | log.Lmicroseconds)

	log.Println("==========================================")
	log.Println("QUIC Multi-ISP Client")
	log.Println("==========================================")

	if testAll {
		log.Println("Mode: Testing ALL ISPs")
		runAllISPs()
	} else {
		config, ok := ispConfigs[ispNum]
		if !ok {
			log.Fatalf("Invalid ISP number: %d", ispNum)
		}
		log.Printf("Mode: Testing %s only", config.name)
		runSingleISP(ispNum)
	}

	log.Println("==========================================")
	log.Println("All tests completed")
	log.Println("==========================================")
}

func runSingleISP(ispNum int) {
	config := ispConfigs[ispNum]

	log.Printf("Starting %s test", config.name)
	log.Printf("  Interface: %s", config.iface)
	log.Printf("  Local IP:  %s", config.localIP)
	log.Printf("  Target:    %s", config.serverIP)

	conn, err := connectToServer(config)
	if err != nil {
		log.Printf("✗ %s connection failed: %v", config.name, err)
		return
	}
	defer conn.CloseWithError(0, "")

	log.Printf("✓ %s connected", config.name)
	runStreamTests(conn, 3, config.name)
	log.Printf("✓ %s test completed", config.name)
}

func runAllISPs() {
	var wg sync.WaitGroup
	results := make(chan string, 2)

	for ispNum := 0; ispNum <= 1; ispNum++ {
		wg.Add(1)
		go func(n int) {
			defer wg.Done()
			config := ispConfigs[n]

			log.Printf("")
			log.Printf("Starting %s test...", config.name)
			log.Printf("  Interface: %s", config.iface)
			log.Printf("  Local IP:  %s", config.localIP)
			log.Printf("  Target:    %s", config.serverIP)

			start := time.Now()
			conn, err := connectToServer(config)
			if err != nil {
				log.Printf("✗ %s connection FAILED: %v", config.name, err)
				results <- fmt.Sprintf("✗ %s: Connection failed - %v", config.name, err)
				return
			}
			defer conn.CloseWithError(0, "")

			log.Printf("✓ %s CONNECTED", config.name)
			runStreamTests(conn, 3, config.name)
			duration := time.Since(start)

			log.Printf("✓ %s test completed in %v", config.name, duration)
			results <- fmt.Sprintf("✓ %s: Success in %v", config.name, duration)
		}(ispNum)
	}

	wg.Wait()
	close(results)

	log.Println("")
	log.Println("========== TEST SUMMARY ==========")
	for result := range results {
		log.Println(result)
	}
	log.Println("==================================")
}

func connectToServer(config struct {
	localIP  string
	serverIP string
	server   string
	iface    string
	name     string
}) (*quic.Conn, error) {

	tlsConf := &tls.Config{
		InsecureSkipVerify: true,
		NextProtos:         []string{"quic-example"},
	}

	maxRetries := 10
	retryDelay := 2 * time.Second

	var conn *quic.Conn
	var err error

	for i := 0; i < maxRetries; i++ {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)

		// Create local UDP address bound to specific IP
		localAddr := &net.UDPAddr{
			IP:   net.ParseIP(config.localIP),
			Port: 0,
		}

		remoteAddr, err := net.ResolveUDPAddr("udp", config.server)
		if err != nil {
			cancel()
			return nil, fmt.Errorf("failed to resolve server: %w", err)
		}

		// Create UDP connection from local IP
		udpConn, err := net.ListenUDP("udp", localAddr)
		if err != nil {
			cancel()
			return nil, fmt.Errorf("failed to listen on %s: %w", config.localIP, err)
		}

		start := time.Now()
		conn, err = quic.Dial(ctx, udpConn, remoteAddr, tlsConf, nil)
		cancel()

		if err == nil {
			log.Printf("  [%s] Connection established in %v", config.name, time.Since(start))
			break
		}

		udpConn.Close()
		if i < maxRetries-1 {
			log.Printf("  [%s] Retry %d/%d in %v...", config.name, i+1, maxRetries, retryDelay)
			time.Sleep(retryDelay)
		}
	}

	if err != nil {
		return nil, fmt.Errorf("failed after %d attempts: %w", maxRetries, err)
	}

	return conn, nil
}

func runStreamTests(conn *quic.Conn, numStreams int, ispName string) {
	var wg sync.WaitGroup

	for i := 0; i < numStreams; i++ {
		wg.Add(1)
		go func(streamID int) {
			defer wg.Done()
			if err := runStreamTest(conn, streamID, ispName); err != nil {
				log.Printf("  [%s] Stream %d failed: %v", ispName, streamID, err)
			}
		}(i + 1)
	}

	wg.Wait()
}

func runStreamTest(conn *quic.Conn, streamID int, ispName string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	stream, err := conn.OpenStreamSync(ctx)
	if err != nil {
		return fmt.Errorf("failed to open stream: %w", err)
	}
	defer stream.Close()

	message := fmt.Sprintf("[%s] Stream %d", ispName, streamID)
	if _, err := stream.Write([]byte(message)); err != nil {
		return fmt.Errorf("failed to write: %w", err)
	}

	buf := make([]byte, 1024)
	n, err := io.ReadFull(stream, buf[:len(message)+18])
	if err != nil && err != io.ErrUnexpectedEOF {
		return fmt.Errorf("failed to read: %w", err)
	}

	log.Printf("  [%s] Stream %d: Sent %d bytes, received %d bytes",
		ispName, streamID, len(message), n)

	return nil
}
