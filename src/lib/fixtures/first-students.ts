export const firstStudents = [
  { email: "yeni@ogr.demo.edu.tr", firstName: "Ada", lastName: "Deniz", no: "230109901" },
  { email: "ilk@ogr.demo.edu.tr", firstName: "Duru", lastName: "Mercan", no: "230109903" },
  { email: "deneme@ogr.demo.edu.tr", firstName: "Ege", lastName: "Kaya", no: "230109902" },
];

export function allowExamples(email: string, studentNo: string | null) {
  return (process.env.NODE_ENV === "development" || process.env.DEMO_MODE === "1") && !process.env.SMTP_HOST &&
    !process.env.TELEGRAM_BOT_TOKEN && !process.env.WHATSAPP_CLOUD_TOKEN &&
    firstStudents.some(s => s.email === email && s.no === studentNo);
}
