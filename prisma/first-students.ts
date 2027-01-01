import { db } from "../src/lib/db";
import { fakeTc } from "../src/lib/fixtures/scenario";
import { firstStudents } from "../src/lib/fixtures/first-students";
import bcrypt from "bcryptjs";

export async function addFirstStudents() {
  if (process.env.NODE_ENV === "production" && process.env.DEMO_MODE !== "1") throw new Error("Yalnızca demo ortamı için.");
  const advisor = await db.user.findFirstOrThrow({where:{email:"danisman@demo.edu.tr",role:"ADVISOR"}});
  const hash = await bcrypt.hash("Demo123!", 11);
  for (const s of firstStudents) {
    await db.user.upsert({
      where: { email:s.email }, update: {},
      create: {
        email:s.email, firstName:s.firstName, lastName:s.lastName, passwordHash:hash,
        role:"STUDENT", departmentId:advisor.departmentId, phone:"0532000000"+s.no.slice(-1),
        studentProfile:{create:{ studentNo:s.no, classYear:3, advisorId:advisor.id,
          birthDate:new Date("2005-04-12T00:00:00Z"), tcKimlikNo:fakeTc(Number(s.no.slice(-4))+9000) }},
      },
    });
  }
}
