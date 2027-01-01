// Who is at the other end, by what answers. It may not be the server: a program in front of it wants to know who is there,
// and something else can answer when neither can be reached.

export type Reach = "online" | "offline" | "expired";
// `refused` is for somebody else than the one whose notebook it is.
export const answeredBy = ({
  type,
  status,
}: Pick<Response, "type" | "status">): Reach | "refused" => {
  // Led elsewhere, to say who is there: this page can't follow.
  if (type === "opaqueredirect" || status === 401) return "expired";
  if (status === 403) return "refused";
  return status === 404 || status >= 500 ? "offline" : "online";
};
