import axios from "axios"
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react"

const MAX_CURRENT_GAMES = 3
const MAX_PAST_GAMES = 5
const CACHE_KEY = `lichess_app_state`
const TTL_MS = 5 * 60 * 1000 // 10 minutes

type GameURLs = {
    current: string[],
    past: string[]
}

type Ratings = {
    bullet: number | null,
    blitz: number | null,
    rapid: number | null
}

type AppState = {
    gamesUrls: GameURLs | null,
    ratings: Ratings,
    isLoading: boolean,
    refresh: () => Promise<void>
}

type CachedPayload = {
	expiresAt: number
	gamesUrls: GameURLs
	ratings: Ratings
}

const readCache = (): CachedPayload | null => {
	try {
		const raw = sessionStorage.getItem(CACHE_KEY)
		if (!raw) return null
		const parsed = JSON.parse(raw) as CachedPayload
		if (typeof parsed.expiresAt !== "number" || Date.now() > parsed.expiresAt) {
			sessionStorage.removeItem(CACHE_KEY)
			return null
		}
		return parsed
	} catch {
		return null
	}
}

const writeCache = (gamesUrls: GameURLs, ratings: Ratings) => {
	try {
		const payload: CachedPayload = {
			expiresAt: Date.now() + TTL_MS,
			gamesUrls,
			ratings,
		}
		sessionStorage.setItem(CACHE_KEY, JSON.stringify(payload))
	} catch {
		// Ignore storage quota/privacy-mode errors
	}
}

const AppStateContext = createContext<AppState | null>(null)

export const AppStateProvider = ({ children }: { children: ReactNode}) => {
    const cached = useMemo(() => readCache(), [])
    const [ratings, setRatings] = useState<Ratings>(cached?.ratings ?? {
        bullet: null,
        blitz: null,
        rapid: null
    })
    const [urls, setUrls] = useState<GameURLs | null>(cached?.gamesUrls ?? null)
    const [isLoading, setIsLoading] = useState(!cached)

    const parsePGNs = (pgns: string): string[] => {
        console.log(pgns)
        const urls: string[] = []

        const data = pgns
        const lines = data.trim().split("\n")

        for (let line of lines) {
            if (line.length === 0)
                continue

            const info = line.split(" ")

            if (info[0] === "[Site") {
                const siteUrl = info[1].slice(1, -2)
                const urlObj = new URL(siteUrl)
                const embedUrl = urlObj.origin + "/embed" + urlObj.pathname
                urls.push(embedUrl)
            }
        }

        return urls
    }

    const fetchAndStore = async (signal?: AbortSignal) => {
		type APIRatings = {
			perfs?: {
				bullet?: { rating?: number }
				blitz?: { rating?: number }
				rapid?: { rating?: number }
			}
		}

		const fetchGames = async (maxGames: number, finished: boolean) => {
			const res = await axios.get<string>(
				`https://lichess.org/api/games/user/SandalBot`,
				{
					headers: { Accept: "application/x-chess-pgn" },
					params: { max: maxGames, finished, moves: false },
					responseType: "text",
					signal,
				}
			)
			return parsePGNs(res.data)
		}

		const [current, past, ratingRes] = await Promise.all([
			fetchGames(MAX_CURRENT_GAMES, false),
			fetchGames(MAX_PAST_GAMES, true),
			axios.get<APIRatings>(`https://lichess.org/api/user/SandalBot`, { signal }),
		])

		const nextUrls: GameURLs = { current, past }
		const perfs = ratingRes.data.perfs
		const nextRatings: Ratings = {
			bullet: perfs?.bullet?.rating ?? null,
			blitz: perfs?.blitz?.rating ?? null,
			rapid: perfs?.rapid?.rating ?? null,
		}

		setUrls(nextUrls)
		setRatings(nextRatings)
		writeCache(nextUrls, nextRatings)
	}

	useEffect(() => {
		if (readCache()) {
			setIsLoading(false)
			return
		}

		const controller = new AbortController()
		let active = true

		fetchAndStore(controller.signal)
			.catch((err) => {
				if (axios.isCancel(err) || !active) return
				console.error(err)
			})
			.finally(() => {
				if (active) setIsLoading(false)
			})

		return () => {
			active = false
			controller.abort()
		}
	}, [])

	const refresh = async () => {
		setIsLoading(true)
		try {
			await fetchAndStore()
		} finally {
			setIsLoading(false)
		}
	}

	const value = useMemo(
		() => ({ gamesUrls: urls, ratings, isLoading, refresh }),
		[urls, ratings, isLoading]
	)

    return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>
}

export const useAppState = (): AppState => {
    const state = useContext(AppStateContext)
    if (!state) throw new Error("useAppState must be used inside AppStateProvider")
    return state
}