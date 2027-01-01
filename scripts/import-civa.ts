import { importCivaFaq } from "../prisma/civa-faq";
import { db } from "../src/lib/db";

importCivaFaq().then(n=>console.log("Eklenen SSS taslağı:",n)).finally(()=>db.$disconnect());
