import { GameResponseType, type GameState, type GameResponse, AnalysisResponseType, AnalysisResponse } from "../src/game"
import { z } from 'zod'

export const parseGameResponse = (res: any): GameResponse => {
    const gameSchema = z.object({
        type: z.enum(Object.values(GameResponseType)),
        state: z.object({
            moves: z.array(z.string().trim().min(1)),
            turn: z.enum(["w", "b"]),
            fen: z.string().trim().min(1),
            engineColor: z.enum(["w", "b"]),
            times: z.object({
                sides: z.object({ w: z.number().int(), b: z.number().int() }),
                inc: z.object({ w: z.number().int().positive(), b: z.number().int().positive() })
            }),
            result: z.object({
                isGameOver: z.coerce.boolean(),
                isCheckmate: z.coerce.boolean(),
                isDraw: z.coerce.boolean(),
                isDrawByFiftyMoves: z.coerce.boolean(),
                isInsufficientMaterial: z.coerce.boolean(),
                isStalemate: z.coerce.boolean(),
                isThreefoldRepetition: z.coerce.boolean()
            })
        }).optional()
    })
    // If ACK, doesnt need state
    .refine(g => !!g.state || g.state === GameResponseType.ACK)

    return gameSchema.parse(res)
}

export const parseAnalysisResponse = (res: any): AnalysisResponse => {
    const zInt = z.coerce.number().int()
    const zPosInt = zInt.min(0)
    const analysisSchema = z.object({
        type: z.enum(Object.values(AnalysisResponseType)),
        info: z.object({
            depth: zPosInt.nullable(),
            seldepth: zPosInt.nullable(),
            multipv: zPosInt.nullable(),
            score: zInt.nullable(),
            nodes: zPosInt.nullable(),
            nps: zPosInt.nullable(),
            hashfull: zPosInt.nullable(),
            tbhits: zPosInt.nullable(),
            time: zPosInt.nullable(),
            pv: z.array(z.string().trim().min(1)).nullable()
        }).optional()
    })

    return analysisSchema.parse(res)
}