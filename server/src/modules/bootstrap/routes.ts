import { Router } from 'express'
import { asyncHandler } from '../../lib/http.js'
import { buildAppState } from '../../services/state.js'

export const bootstrapRouter = Router()

bootstrapRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const user = req.user!
    const state = await buildAppState(user.role, user.employeeId)
    state.users = [
      {
        id: user.id,
        employeeId: user.employeeId,
        name: user.name,
        email: user.email,
        role: user.role,
        position: user.position,
        department: user.department as never,
      },
    ]
    res.json(state)
  }),
)
