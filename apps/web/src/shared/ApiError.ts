export class ApiError extends Error {
  status: number;
  detail: unknown;
  constructor(status: number, detail: unknown) {
    super(typeof detail === "string" ? detail :
      detail && typeof detail === "object" && "message" in detail && typeof detail.message === "string"
        ? detail.message : `HTTP ${status}`);
    this.status = status;
    this.detail = detail;
  }
}
