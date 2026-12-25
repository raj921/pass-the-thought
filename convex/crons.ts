import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
crons.interval("let go of quiet devices", { seconds: 30 }, internal.members.sweep);
export default crons;
