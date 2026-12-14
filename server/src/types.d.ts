import 'express-session'
import type { Pool } from 'mysql2/promise'
import 'express-serve-static-core'
import type moment from 'moment'
import type { GlideClient } from '@valkey/valkey-glide'

declare global {
	type IdentifiedSocket = WebSocket & {
		connectionId: string
		userId?: string
	}

	enum MessageType {
		PING = "ping",
		MOVE = "move",
		MAKE_MOVE = "makeMove",
		ANALYSIS = "analysis",
		QUIT = "quit"
	}
}