
import { getBootstrap } from "@matchday/fpl/index";
import { fplErrorResponse } from "../_error";

export async function GET() {
  try {
    return Response.json(await getBootstrap());
  } catch (err) {
    return fplErrorResponse(err);
  }
}
