"use client";

import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import { useSession } from "next-auth/react";
import { io, type Socket } from "socket.io-client";

const SocketContext = createContext<Socket | null>(null);

export const useSocket = () => {
  return useContext(SocketContext);
};

/**
 * Real-time notification
 */
export const SocketProvider = ({ children }: { children: ReactNode }) => {
  const [sockset, setsocket] = useState<Socket | null>(null);
  const { data: session } = useSession();
  const isAdmin =
    (session as unknown as { role?: string } | null)?.role === "ADMIN";

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SOCKET_URL;
    if (!isAdmin || !url) return;

    const socketIo = io(url, {
      // Called on every connect and reconnect, so a fresh token is used each
      // time. Without a token the server refuses the connection.
      auth: (cb) => {
        fetch("/api/socket/token", { cache: "no-store" })
          .then((res) => (res.ok ? res.json() : null))
          .then((body) => cb({ token: body?.token }))
          .catch(() => cb({}));
      },
    });
    socketIo.on("connect_error", (err) => {
      if (process.env.NODE_ENV !== "production") {
        console.log("Socket connection error:", err.message);
      }
    });
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setsocket(socketIo);
    return () => {
      socketIo.disconnect();
      setsocket(null);
    };
  }, [isAdmin]);

  return (
    <SocketContext.Provider value={sockset}>{children}</SocketContext.Provider>
  );
};
