import { db } from "../db";
import { getSetting } from "../settings";
import { buildContext, type CalendarContext } from "./engine";

export async function loadCalendarContext(): Promise<CalendarContext> {
  const [events, workWeek] = await Promise.all([db.calendarEvent.findMany(), getSetting("calendar.workWeek")]);
  return buildContext(events, workWeek);
}

export async function upcomingEvents(limit = 6) {
  const today = new Date(new Date().toISOString().slice(0, 10));
  return db.calendarEvent.findMany({
    where: { endDate: { gte: today } },
    orderBy: { startDate: "asc" },
    take: limit,
  });
}
