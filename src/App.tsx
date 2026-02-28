import React, { useState, useEffect, useCallback } from 'react';
import { Chess, Move } from 'chess.js';
import { io, Socket } from 'socket.io-client';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Trophy, 
  User, 
  RotateCcw, 
  ChevronRight, 
  Copy, 
  Check, 
  Hash,
  Sword,
  Shield,
  Clock
} from 'lucide-react';
import { cn } from './lib/utils';

// --- Components ---

const Piece = ({ type, color, isDragging }: { type: string; color: string; isDragging?: boolean }) => {
  const pieceMap: Record<string, string> = {
    p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚',
    P: '♙', N: '♘', B: '♗', R: '♖', Q: '♕', K: '♔'
  };

  const symbol = color === 'w' ? pieceMap[type.toUpperCase()] : pieceMap[type.toLowerCase()];
  
  return (
    <div className={cn(
      "text-4xl sm:text-5xl flex items-center justify-center select-none cursor-grab active:cursor-grabbing transition-transform",
      color === 'w' ? "text-slate-100 drop-shadow-[0_2px_2px_rgba(0,0,0,0.5)]" : "text-slate-900 drop-shadow-[0_2px_2px_rgba(255,255,255,0.2)]",
      isDragging && "scale-125 opacity-50"
    )}>
      {symbol}
    </div>
  );
};

export default function App() {
  const [game, setGame] = useState(new Chess());
  const [socket, setSocket] = useState<Socket | null>(null);
  const [roomId, setRoomId] = useState('');
  const [inputRoomId, setInputRoomId] = useState('');
  const [playerColor, setPlayerColor] = useState<'w' | 'b' | null>(null);
  const [gameState, setGameState] = useState<'lobby' | 'playing' | 'waiting'>('lobby');
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [lastMove, setLastMove] = useState<Move | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const newSocket = io();
    setSocket(newSocket);

    newSocket.on('player-assignment', (color: 'w' | 'b') => {
      setPlayerColor(color);
      setGameState('waiting');
    });

    newSocket.on('game-start', ({ fen }) => {
      setGame(new Chess(fen));
      setGameState('playing');
    });

    newSocket.on('move-made', (move: Move) => {
      setGame((prev) => {
        const next = new Chess(prev.fen());
        next.move(move);
        setLastMove(move);
        return next;
      });
    });

    newSocket.on('game-reset', (fen) => {
      setGame(new Chess(fen));
      setLastMove(null);
    });

    return () => {
      newSocket.disconnect();
    };
  }, []);

  const handleJoinRoom = (id?: string) => {
    const targetId = id || inputRoomId;
    if (!targetId) return;
    setRoomId(targetId);
    socket?.emit('join-room', { roomId: targetId });
  };

  const createRoom = () => {
    const id = Math.random().toString(36).substring(2, 8).toUpperCase();
    handleJoinRoom(id);
  };

  const onSquareClick = (square: string) => {
    if (gameState !== 'playing' || game.turn() !== playerColor) return;

    // If a square is already selected
    if (selectedSquare) {
      try {
        const move = game.move({
          from: selectedSquare,
          to: square,
          promotion: 'q', // always promote to queen for simplicity
        });

        if (move) {
          socket?.emit('move', { roomId, move });
          setLastMove(move);
          setSelectedSquare(null);
          return;
        }
      } catch (e) {
        // Invalid move
      }
    }

    // Select new square if it has a piece of player's color
    const piece = game.get(square as any);
    if (piece && piece.color === playerColor) {
      setSelectedSquare(square);
    } else {
      setSelectedSquare(null);
    }
  };

  const resetGame = () => {
    socket?.emit('reset-game', roomId);
  };

  const copyRoomId = () => {
    navigator.clipboard.writeText(roomId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const renderBoard = () => {
    const squares = [];
    const board = game.board();
    
    // Flip board for black player
    const rows = playerColor === 'b' ? [...board].reverse() : board;
    
    rows.forEach((row, i) => {
      const actualRow = playerColor === 'b' ? i : 7 - i;
      const cols = playerColor === 'b' ? [...row].reverse() : row;
      
      cols.forEach((piece, j) => {
        const actualCol = playerColor === 'b' ? 7 - j : j;
        const squareName = `${String.fromCharCode(97 + actualCol)}${actualRow + 1}`;
        const isDark = (actualRow + actualCol) % 2 === 0;
        const isSelected = selectedSquare === squareName;
        const isLastMove = lastMove && (lastMove.from === squareName || lastMove.to === squareName);
        const isCheck = game.inCheck() && piece?.type === 'k' && piece?.color === game.turn();

        squares.push(
          <div
            key={squareName}
            onClick={() => onSquareClick(squareName)}
            className={cn(
              "relative aspect-square flex items-center justify-center transition-colors duration-200 cursor-pointer",
              isDark ? "bg-[#769656]" : "bg-[#eeeed2]",
              isSelected && "bg-yellow-200/60",
              isLastMove && "bg-yellow-400/40",
              isCheck && "bg-red-500/60"
            )}
          >
            {/* Coordinates */}
            {actualCol === 0 && (
              <span className={cn(
                "absolute top-0.5 left-0.5 text-[10px] font-bold",
                isDark ? "text-[#eeeed2]" : "text-[#769656]"
              )}>
                {actualRow + 1}
              </span>
            )}
            {actualRow === 0 && (
              <span className={cn(
                "absolute bottom-0.5 right-0.5 text-[10px] font-bold",
                isDark ? "text-[#eeeed2]" : "text-[#769656]"
              )}>
                {String.fromCharCode(97 + actualCol)}
              </span>
            )}

            {/* Piece */}
            <AnimatePresence mode="popLayout">
              {piece && (
                <motion.div
                  key={`${piece.type}-${piece.color}-${squareName}`}
                  initial={{ scale: 0.5, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.5, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 300, damping: 25 }}
                >
                  <Piece type={piece.type} color={piece.color} />
                </motion.div>
              )}
            </AnimatePresence>

            {/* Legal Move Dot */}
            {selectedSquare && game.moves({ square: selectedSquare as any, verbose: true }).some(m => m.to === squareName) && (
              <div className="absolute w-3 h-3 bg-black/10 rounded-full" />
            )}
          </div>
        );
      });
    });

    return squares;
  };

  if (gameState === 'lobby') {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[#0a0a0a] overflow-hidden relative">
        {/* Background Decoration */}
        <div className="absolute inset-0 opacity-10 pointer-events-none">
          <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-emerald-500 blur-[120px] rounded-full" />
          <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-blue-500 blur-[120px] rounded-full" />
        </div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md bg-zinc-900/50 backdrop-blur-xl border border-white/10 p-8 rounded-3xl shadow-2xl relative z-10"
        >
          <div className="flex flex-col items-center mb-8">
            <div className="w-16 h-16 bg-emerald-500/20 rounded-2xl flex items-center justify-center mb-4 border border-emerald-500/30">
              <Sword className="w-8 h-8 text-emerald-400" />
            </div>
            <h1 className="text-4xl font-serif italic font-bold tracking-tight mb-2">Grandmaster</h1>
            <p className="text-zinc-400 text-sm">Real-time Online Chess</p>
          </div>

          <div className="space-y-4">
            <button 
              onClick={createRoom}
              className="w-full py-4 bg-emerald-500 hover:bg-emerald-400 text-black font-bold rounded-xl transition-all flex items-center justify-center gap-2 group"
            >
              Create New Game
              <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </button>

            <div className="relative flex items-center">
              <div className="flex-grow border-t border-white/5"></div>
              <span className="px-4 text-xs text-zinc-500 uppercase tracking-widest font-bold">OR JOIN</span>
              <div className="flex-grow border-t border-white/5"></div>
            </div>

            <div className="flex gap-2">
              <div className="relative flex-grow">
                <Hash className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                <input 
                  type="text" 
                  placeholder="Enter Room Code"
                  value={inputRoomId}
                  onChange={(e) => setInputRoomId(e.target.value.toUpperCase())}
                  className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-10 pr-4 focus:outline-none focus:border-emerald-500/50 transition-colors uppercase font-mono"
                />
              </div>
              <button 
                onClick={() => handleJoinRoom()}
                className="px-6 bg-white/10 hover:bg-white/20 font-bold rounded-xl transition-all"
              >
                Join
              </button>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-white/5 flex justify-center gap-6 text-zinc-500">
            <div className="flex items-center gap-1.5 text-xs">
              <Shield className="w-3 h-3" /> Secure
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <Clock className="w-3 h-3" /> Real-time
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <User className="w-3 h-3" /> 2 Players
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0a0a0a] flex flex-col lg:flex-row items-center justify-center p-4 gap-8">
      {/* Game Info Mobile */}
      <div className="lg:hidden w-full max-w-[500px] flex justify-between items-center bg-zinc-900/50 p-4 rounded-2xl border border-white/10">
        <div className="flex items-center gap-3">
          <div className={cn(
            "w-10 h-10 rounded-xl flex items-center justify-center",
            playerColor === 'w' ? "bg-white text-black" : "bg-zinc-800 text-white"
          )}>
            <User className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-zinc-500 font-bold uppercase tracking-wider">You are</p>
            <p className="font-bold">{playerColor === 'w' ? 'White' : 'Black'}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-xs text-zinc-500 font-bold uppercase tracking-wider">Turn</p>
          <p className={cn("font-bold", game.turn() === playerColor ? "text-emerald-400" : "text-zinc-400")}>
            {game.turn() === 'w' ? 'White' : 'Black'}
          </p>
        </div>
      </div>

      {/* Chess Board */}
      <div className="relative w-full max-w-[500px] aspect-square bg-zinc-900 p-2 rounded-xl shadow-2xl border border-white/10">
        <div className="grid grid-cols-8 w-full h-full rounded-lg overflow-hidden border-4 border-zinc-800">
          {renderBoard()}
        </div>

        {/* Game Over Overlay */}
        <AnimatePresence>
          {(game.isGameOver()) && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="absolute inset-0 z-20 flex items-center justify-center p-8"
            >
              <div className="absolute inset-0 bg-black/60 backdrop-blur-sm rounded-lg" />
              <div className="relative bg-zinc-900 border border-white/10 p-8 rounded-3xl shadow-2xl text-center max-w-xs w-full">
                <div className="w-16 h-16 bg-yellow-500/20 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-yellow-500/30">
                  <Trophy className="w-8 h-8 text-yellow-500" />
                </div>
                <h2 className="text-2xl font-serif italic font-bold mb-2">Game Over</h2>
                <p className="text-zinc-400 mb-6">
                  {game.isCheckmate() ? `Checkmate! ${game.turn() === 'w' ? 'Black' : 'White'} wins.` : 'Draw!'}
                </p>
                <button 
                  onClick={resetGame}
                  className="w-full py-3 bg-white text-black font-bold rounded-xl hover:bg-zinc-200 transition-colors flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" /> Rematch
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Waiting Overlay */}
        <AnimatePresence>
          {gameState === 'waiting' && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="absolute inset-0 z-20 flex items-center justify-center p-8"
            >
              <div className="absolute inset-0 bg-black/80 backdrop-blur-md rounded-lg" />
              <div className="relative text-center">
                <div className="w-12 h-12 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-6" />
                <h2 className="text-xl font-bold mb-2">Waiting for Opponent</h2>
                <p className="text-zinc-400 text-sm mb-6">Share this code with a friend to start playing</p>
                
                <div className="flex items-center gap-2 bg-white/5 p-2 rounded-xl border border-white/10">
                  <code className="flex-grow font-mono text-lg font-bold text-emerald-400 px-2">{roomId}</code>
                  <button 
                    onClick={copyRoomId}
                    className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                  >
                    {copied ? <Check className="w-5 h-5 text-emerald-500" /> : <Copy className="w-5 h-5" />}
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Sidebar / Info Desktop */}
      <div className="hidden lg:flex flex-col w-80 gap-4">
        <div className="bg-zinc-900/50 backdrop-blur-xl border border-white/10 p-6 rounded-3xl shadow-xl">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-serif italic font-bold">Game Info</h2>
            <div className="px-3 py-1 bg-emerald-500/10 border border-emerald-500/20 rounded-full">
              <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest">Live</span>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between p-3 bg-white/5 rounded-2xl border border-white/5">
              <div className="flex items-center gap-3">
                <div className={cn(
                  "w-8 h-8 rounded-lg flex items-center justify-center",
                  playerColor === 'w' ? "bg-white text-black" : "bg-zinc-800 text-white"
                )}>
                  <User className="w-4 h-4" />
                </div>
                <span className="text-sm font-bold">You ({playerColor === 'w' ? 'White' : 'Black'})</span>
              </div>
            </div>

            <div className="flex items-center justify-between p-3 bg-white/5 rounded-2xl border border-white/5">
              <div className="flex items-center gap-3">
                <div className={cn(
                  "w-8 h-8 rounded-lg flex items-center justify-center",
                  game.turn() === 'w' ? "bg-white text-black" : "bg-zinc-800 text-white"
                )}>
                  <Clock className="w-4 h-4" />
                </div>
                <span className="text-sm font-bold">Turn: {game.turn() === 'w' ? 'White' : 'Black'}</span>
              </div>
              {game.turn() === playerColor && (
                <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
              )}
            </div>
          </div>

          <div className="mt-6 pt-6 border-t border-white/5">
            <p className="text-xs text-zinc-500 font-bold uppercase tracking-wider mb-3">Room Code</p>
            <div className="flex items-center gap-2 bg-white/5 p-2 rounded-xl border border-white/10">
              <code className="flex-grow font-mono text-sm font-bold text-emerald-400 px-2">{roomId}</code>
              <button 
                onClick={copyRoomId}
                className="p-1.5 hover:bg-white/10 rounded-lg transition-colors"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        <button 
          onClick={resetGame}
          className="w-full py-4 bg-white/5 hover:bg-white/10 border border-white/10 text-white font-bold rounded-2xl transition-all flex items-center justify-center gap-2"
        >
          <RotateCcw className="w-4 h-4" /> Reset Game
        </button>
      </div>
    </div>
  );
}
