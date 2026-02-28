import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import { createServer as createViteServer } from "vite";
import path from "path";

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"],
    },
  });

  const PORT = 3000;

  // Game state storage (in-memory for this demo)
  const rooms = new Map<string, { players: string[]; fen: string; history: any[] }>();

  io.on("connection", (socket) => {
    console.log("User connected:", socket.id);

    socket.on("join-room", ({ roomId, playerName }) => {
      const room = rooms.get(roomId);
      
      if (!room) {
        // Create room
        rooms.set(roomId, {
          players: [socket.id],
          fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
          history: []
        });
        socket.join(roomId);
        socket.emit("player-assignment", "w");
        console.log(`Room ${roomId} created by ${socket.id}`);
      } else if (room.players.length < 2) {
        // Join room
        room.players.push(socket.id);
        socket.join(roomId);
        socket.emit("player-assignment", "b");
        io.to(roomId).emit("game-start", { fen: room.fen });
        console.log(`User ${socket.id} joined room ${roomId}`);
      } else {
        socket.emit("error", "Room is full");
      }
    });

    socket.on("move", ({ roomId, move }) => {
      const room = rooms.get(roomId);
      if (room) {
        room.fen = move.after;
        room.history.push(move);
        socket.to(roomId).emit("move-made", move);
      }
    });

    socket.on("reset-game", (roomId) => {
      const room = rooms.get(roomId);
      if (room) {
        room.fen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
        room.history = [];
        io.to(roomId).emit("game-reset", room.fen);
      }
    });

    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.id);
      // Cleanup rooms could be added here
    });
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(process.cwd(), "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(process.cwd(), "dist", "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
