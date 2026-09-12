package main

import (
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"log"
	"math/big"
	"os"

	"github.com/quic-go/quic-go"
)

const addr = "0.0.0.0:4343"

func main() {
	// Create logs directory
	if err := os.MkdirAll("/logs", 0755); err != nil {
		log.Fatalf("Failed to create logs directory: %v", err)
	}

	logFile, err := os.OpenFile("/logs/server.log", os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0644)
	if err != nil {
		log.Fatalf("Failed to open log file: %v", err)
	}
	defer logFile.Close()

	log.SetOutput(logFile)
	log.Println("==========================================")
	log.Println("QUIC Server Starting (for client0)")
	log.Println("==========================================")

	// Generate TLS config
	tlsConf := generateTLSConfig()

	// Listen for QUIC connections
	listener, err := quic.ListenAddr(addr, tlsConf, nil)
	if err != nil {
		log.Fatalf("Failed to listen: %v", err)
	}
	defer listener.Close()

	log.Printf("QUIC server listening on %s", addr)
	log.Println("Waiting for connections from client0...")

	// Accept connections
	for {
		conn, err := listener.Accept(context.Background())
		if err != nil {
			log.Printf("Failed to accept connection: %v", err)
			continue
		}

		log.Printf("New connection from %s", conn.RemoteAddr())
		go handleConnection(conn)
	}
}

func handleConnection(conn *quic.Conn) {
	defer func() {
		log.Printf("Connection from %s closed", conn.RemoteAddr())
		if err := conn.CloseWithError(0, ""); err != nil {
			log.Printf("Error closing connection: %v", err)
		}
	}()

	streamID := 0
	for {
		stream, err := conn.AcceptStream(context.Background())
		if err != nil {
			log.Printf("Failed to accept stream: %v", err)
			return
		}

		streamID++
		log.Printf("Accepted stream %d from %s", streamID, conn.RemoteAddr())
		go handleStream(stream, streamID)
	}
}

func handleStream(stream *quic.Stream, streamID int) {
	defer stream.Close()

	buf := make([]byte, 1024)
	for {
		n, err := stream.Read(buf)
		if err != nil {
			log.Printf("Stream %d: Read error: %v", streamID, err)
			return
		}

		message := string(buf[:n])
		log.Printf("Stream %d: Received: %s", streamID, message)

		// Echo response
		response := "Client received: " + message + "\n"
		if _, err := (*stream).Write([]byte(response)); err != nil {
			log.Printf("Stream %d: Write error: %v", streamID, err)
			return
		}

		log.Printf("Stream %d: Sent response", streamID)
	}
}

// Generate a self-signed TLS certificate
func generateTLSConfig() *tls.Config {
	_, priv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		panic(err)
	}
	template := x509.Certificate{SerialNumber: big.NewInt(1)}
	certDER, err := x509.CreateCertificate(rand.Reader, &template, &template, priv.Public(), priv)
	if err != nil {
		panic(err)
	}

	return &tls.Config{
		Certificates: []tls.Certificate{{
			Certificate: [][]byte{certDER},
			PrivateKey:  priv,
		}},
		NextProtos: []string{"quic-example"},
	}
}
