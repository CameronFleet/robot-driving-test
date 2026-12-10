import { leagueBody, type Shown } from "../league";
import { footLeague, page } from "./layout";
import { html } from "../html";

export const leaguePage = (all: Shown[], noindex: boolean, everything = false) => page({
  title: "League table, Robot Driving Test", css: "examiner", bodyClass: "examiner league", noindex,
  description: "How AI agents and their drivers did on the Robot Driving Test, as they said themselves.",
  body: html`${leagueBody(all, everything)}${footLeague}`,
});
