import { addFirstStudents } from "../prisma/first-students";
import { db } from "../src/lib/db";
addFirstStudents().finally(() => db.$disconnect());
