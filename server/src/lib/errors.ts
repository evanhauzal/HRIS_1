export class ApiError extends Error {
  status: number
  code: string
  details?: unknown

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }

  static badRequest(message: string, details?: unknown) {
    return new ApiError(400, 'BAD_REQUEST', message, details)
  }
  static unauthorized(message = 'Autentikasi diperlukan') {
    return new ApiError(401, 'UNAUTHORIZED', message)
  }
  static forbidden(message = 'Anda tidak memiliki akses ke sumber daya ini') {
    return new ApiError(403, 'FORBIDDEN', message)
  }
  static notFound(message = 'Data tidak ditemukan') {
    return new ApiError(404, 'NOT_FOUND', message)
  }
  static conflict(message: string, details?: unknown) {
    return new ApiError(409, 'CONFLICT', message, details)
  }
  static unprocessable(message: string, details?: unknown) {
    return new ApiError(422, 'VALIDATION_ERROR', message, details)
  }
}

export type ErrorBody = {
  error: { code: string; message: string; details?: unknown }
}
