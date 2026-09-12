package main

import (
	"context"
	"crypto/tls"
	"fmt"
	"io"
	"log"
	"net"
	"os"
	"time"

	"github.com/quic-go/quic-go"
)

func main() {
	const (
		serverAddr = "client:4343"     // Connect to client container
		localIP    = "193.167.8.100"   // client0's IP on leftnet2
		ifaceName  = "eth0"             // Network interface
		ispName    = "ISP0"             // ISP identifier
	)

	if err := os.MkdirAll("/logs", 0755); err != nil {
		log.Fatalf("Failed to create logs directory: %v", err)
	}

	logFile, err := os.OpenFile("/logs/client0.log", os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0644)
	if err != nil {
		log.Fatalf("Failed to open log file: %v", err)
	}
	defer logFile.Close()

	log.SetOutput(logFile)
	log.SetFlags(log.LstdFlags | log.Lmicroseconds)

	log.Println("==========================================")
	log.Println("QUIC Client - ISP0 Only")
	log.Println("==========================================")
	log.Printf("Interface: %s", ifaceName)
	log.Printf("Local IP:  %s", localIP)
	log.Printf("Target:    %s", serverAddr)
	log.Println("==========================================")

	tlsConf := &tls.Config{
		InsecureSkipVerify: true,
		NextProtos:         []string{"quic-example"},
	}

	maxRetries := 10
	retryDelay := 2 * time.Second

	var conn *quic.Conn

	for i := 0; i < maxRetries; i++ {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)

		// Create local UDP address bound to specific IP
		localAddr := &net.UDPAddr{
			IP:   net.ParseIP(localIP),
			Port: 0,
		}

		remoteAddr, err := net.ResolveUDPAddr("udp", serverAddr)
		if err != nil {
			cancel()
			log.Fatalf("Failed to resolve server: %v", err)
		}

		// Create UDP connection from local IP
		udpConn, err := net.ListenUDP("udp", localAddr)
		if err != nil {
			cancel()
			log.Fatalf("Failed to listen on %s: %v", localIP, err)
		}

		start := time.Now()
		conn, err = quic.Dial(ctx, udpConn, remoteAddr, tlsConf, nil)
		cancel()

		if err == nil {
			log.Printf("[%s] Connection established in %v", ispName, time.Since(start))
			log.Printf("[%s] CONNECTED", ispName)

			// Run stream tests
			runStreamTests(conn, 3, ispName)

			log.Printf("[%s] Test completed successfully", ispName)
			conn.CloseWithError(0, "")

			log.Println("==========================================")
			log.Println("Test completed")
			log.Println("==========================================")
			return
		}

		udpConn.Close()
		if i < maxRetries-1 {
			log.Printf("[%s] Retry %d/%d in %v...", ispName, i+1, maxRetries, retryDelay)
			time.Sleep(retryDelay)
		}
	}

	log.Fatalf("[%s] Connection failed after %d attempts: %v", ispName, maxRetries, err)
}

func runStreamTests(conn *quic.Conn, numStreams int, ispName string) {
	for i := 0; i < numStreams; i++ {
		if err := runStreamTest(conn, i+1, ispName); err != nil {
			log.Printf("[%s] Stream %d failed: %v", ispName, i+1, err)
		}
	}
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

	log.Printf("[%s] Stream %d: Sent %d bytes, received %d bytes",
		ispName, streamID, len(message), n)

	return nil
}
