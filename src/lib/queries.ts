import { queryOptions } from "@tanstack/react-query";
import { listCharacters } from "./characters.functions";

export const charactersQuery = queryOptions({
  queryKey: ["characters"],
  queryFn: () => listCharacters(),
  staleTime: 60_000,
});
