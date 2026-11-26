package main

import (
	"fmt"
	"net/http"
	"os"
	"runtime"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	socketio "github.com/zishang520/socket.io/servers/socket/v3"
)

/* ------------------------------ shared data ------------------------------ */

type Item struct {
	ID     int      `json:"id"`
	Name   string   `json:"name"`
	Email  string   `json:"email"`
	Active bool     `json:"active"`
	Score  float64  `json:"score"`
	Tags   []string `json:"tags"`
}

type LargeItem struct {
	ID     int      `json:"id"`
	Name   string   `json:"name"`
	Email  string   `json:"email"`
	Active bool     `json:"active"`
	Score  float64  `json:"score"`
	Tags   []string `json:"tags"`
	Bio    string   `json:"bio"`
}

type Payload struct {
	Items []Item `json:"items"`
}

type LargePayload struct {
	Items []LargeItem `json:"items"`
}

const bio = "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. " +
	"Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. " +
	"Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur."

var payload = buildPayload()
var largePayload = buildLargePayload()

func buildPayload() Payload {
	items := make([]Item, 50)
	for i := 0; i < 50; i++ {
		items[i] = Item{
			ID:     i,
			Name:   fmt.Sprintf("user_%d", i),
			Email:  fmt.Sprintf("user_%d@example.com", i),
			Active: i%2 == 0,
			Score:  float64(i) * 3.5,
			Tags:   []string{"a", "b", "c"},
		}
	}
	return Payload{Items: items}
}

func buildLargePayload() LargePayload {
	items := make([]LargeItem, 1000)
	for i := 0; i < 1000; i++ {
		items[i] = LargeItem{
			ID:     i,
			Name:   fmt.Sprintf("user_%d", i),
			Email:  fmt.Sprintf("user_%d@example.com", i),
			Active: i%2 == 0,
			Score:  float64(i) * 3.5,
			Tags:   []string{"a", "b", "c"},
			Bio:    bio,
		}
	}
	return LargePayload{Items: items}
}

func fib(n int) int {
	if n < 2 {
		return n
	}
	return fib(n-1) + fib(n-2)
}

/* ---------------------------------- JWT ---------------------------------- */

const (
	accessSecret = "lykosjs-bench-access-secret-key-0123456789"
	issuer       = "lykosjs-bench"
)

type benchClaims struct {
	ID        string `json:"id"`
	Role      string `json:"role"`
	TokenType string `json:"tokenType"`
	jwt.RegisteredClaims
}

var jwtParser = jwt.NewParser(
	jwt.WithValidMethods([]string{"HS256"}),
	jwt.WithIssuer(issuer),
)

var secretKey = []byte(accessSecret)

func keyFunc(_ *jwt.Token) (interface{}, error) {
	return secretKey, nil
}

func authenticate(header string) (*benchClaims, bool) {
	parts := strings.Fields(header)
	if len(parts) != 2 || !strings.EqualFold(parts[0], "bearer") {
		return nil, false
	}
	claims := &benchClaims{}
	token, err := jwtParser.ParseWithClaims(parts[1], claims, keyFunc)
	if err != nil || !token.Valid {
		return nil, false
	}
	if claims.TokenType != "access" || claims.ID == "" || claims.Role == "" {
		return nil, false
	}
	return claims, true
}

/* ------------------------------- validation ------------------------------ */

type ValidateRequest struct {
	Name  string   `json:"name" binding:"required,min=2,max=50"`
	Email string   `json:"email" binding:"required,email"`
	Age   int      `json:"age" binding:"required,gte=18,lte=99"`
	Role  string   `json:"role" binding:"required,oneof=user admin moderator"`
	Tags  []string `json:"tags" binding:"omitempty,max=5"`
}

/* --------------------------------- memory -------------------------------- */

// rssMB reads the resident set size on Linux and falls back to the memory
// the Go runtime obtained from the OS on other platforms.
func rssMB() float64 {
	if data, err := os.ReadFile("/proc/self/statm"); err == nil {
		fields := strings.Fields(string(data))
		if len(fields) > 1 {
			if pages, err := strconv.ParseFloat(fields[1], 64); err == nil {
				return roundOne(pages * float64(os.Getpagesize()) / 1048576)
			}
		}
	}
	var m runtime.MemStats
	runtime.ReadMemStats(&m)
	return roundOne(float64(m.Sys) / 1048576)
}

func roundOne(v float64) float64 {
	return float64(int(v*10+0.5)) / 10
}

/* ---------------------------------- main --------------------------------- */

func main() {
	gin.SetMode(gin.ReleaseMode)
	r := gin.New()
	r.Use(gin.Recovery())

	r.GET("/", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"message": "Hello World"})
	})

	r.GET("/json", func(c *gin.Context) {
		c.JSON(http.StatusOK, payload)
	})

	r.GET("/large", func(c *gin.Context) {
		c.JSON(http.StatusOK, largePayload)
	})

	r.GET("/compute", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"result": fib(25)})
	})

	r.GET("/users/:id", func(c *gin.Context) {
		id := c.Param("id")
		c.JSON(http.StatusOK, gin.H{"id": id, "name": "user_" + id})
	})

	r.GET("/users/:id/posts/:postId", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"userId": c.Param("id"), "postId": c.Param("postId")})
	})

	r.GET("/jwt", func(c *gin.Context) {
		claims, ok := authenticate(c.GetHeader("Authorization"))
		if !ok {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
			return
		}
		c.JSON(http.StatusOK, gin.H{"authenticated": true, "id": claims.ID, "role": claims.Role})
	})

	r.POST("/validate", func(c *gin.Context) {
		var req ValidateRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusUnprocessableEntity, gin.H{"errors": err.Error()})
			return
		}
		c.JSON(http.StatusOK, gin.H{"valid": true, "name": req.Name, "email": req.Email})
	})

	r.GET("/memory", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"rssMB": rssMB()})
	})

	// Socket.IO (echo event)
	io := socketio.NewServer(nil, nil)
	io.On("connection", func(clients ...interface{}) {
		client := clients[0].(*socketio.Socket)
		client.On("echo", func(args ...interface{}) {
			client.Emit("echo", args...)
		})
	})
	r.Any("/socket.io/*path", gin.WrapH(io.ServeHandler(nil)))

	fmt.Println("Gin running on http://localhost:7000")
	if err := r.Run(":7000"); err != nil {
		fmt.Println("Failed to start Gin:", err)
		os.Exit(1)
	}
}
