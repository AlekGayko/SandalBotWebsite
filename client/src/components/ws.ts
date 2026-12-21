import { useEffect, useRef, useState } from "react"

const socketProtocol = window.location.protocol === "https:" ? "wss:" : "ws:"
const socketUrl = `${socketProtocol}//${window.location.host}/ws/`

export const useChessSocket = (initMessage: any, onMessage: (event: MessageEvent<any>) => void) => {
    const socketRef = useRef<WebSocket | null>(null)
    const onMessageRef = useRef(onMessage)

    const [isConnected, setIsConnected] = useState(false)
    const [reconnectAttempt, setReconnectAttempt] = useState(0)

     useEffect(() => {
        onMessageRef.current = onMessage;
    }, [onMessage])

    useEffect(() => {
        const socket = new WebSocket(socketUrl)
        socketRef.current = socket

        socket.onopen = () => {
            console.log('Socket Connected.')
            setIsConnected(true)
            sendMessage(initMessage)
        }

        socket.onmessage = (event) => {
            onMessageRef.current(event)
        } 

        socket.onerror = (error) => {
            setIsConnected(false)
            console.error(error)
        }

        socket.onclose = () => {
            setIsConnected(false)
            console.log('Socket Closed.')
        }

        return () => {
            socket.close()
            socketRef.current = null
        }
    }, [reconnectAttempt])

    const sendMessage = (msg: any) => {
        const jsonStr = JSON.stringify(msg)

        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(jsonStr)
        }
    }

    const reconnect = () => {
        console.log('Reconnecting...')
        setReconnectAttempt((prev) => prev + 1)
    }
    
    return { isConnected, sendMessage, reconnect }
}