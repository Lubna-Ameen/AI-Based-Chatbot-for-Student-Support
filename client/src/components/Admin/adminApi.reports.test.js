import { beforeEach, expect, it, vi } from "vitest";
import axios from "axios";
import { get } from "./adminApi";

vi.mock("axios", () => ({ default: { get: vi.fn() } }));

beforeEach(() => vi.resetAllMocks());

it.each([
  "/reports/demo-period",
  "/reports/demo-period.pdf?type=semester",
  "/reports/demo-period.pdf?type=yearly",
  "/reports/summary.pdf",
])("sends the report GET to the backend Admin route: %s", async (path) => {
  const config = path.includes(".pdf") ? { responseType: "blob" } : {};
  const response = { data: path.includes(".pdf") ? new Blob(["%PDF-1.4"]) : { available: true } };
  axios.get.mockResolvedValue(response);
  expect(await get(path, config)).toBe(response);
  expect(axios.get).toHaveBeenCalledWith(
    `${process.env.REACT_APP_API_BASE_URL || "http://localhost:3002"}/admin${path}`,
    { ...config, withCredentials: true }
  );
});

it("propagates a report route 404 instead of hiding it", async () => {
  const error = { response: { status: 404 } };
  axios.get.mockRejectedValue(error);
  await expect(get("/reports/demo-period")).rejects.toBe(error);
});
