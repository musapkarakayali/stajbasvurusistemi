import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Alert, Card, Field, KV, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { dateInput } from "@/lib/format";
import { formatPhone } from "@/lib/validators";
import { saveProfileAction } from "../actions";

export const metadata = { title: "Profilim" };

export default async function ProfilePage() {
  const user = await requirePageUser(["STUDENT"]);
  const p = await db.studentProfile.findUniqueOrThrow({ where: { id: user.studentProfileId! }, include: { user: { include: { department: { include: { faculty: true } } } }, advisor: true } });
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Profilim" description="Bu bilgiler başvurunuzda ve staj bürosuna iletilen sigorta listesinde kullanılır." />
      <Card title="Kurum bilgileri" description="Öğrenci işleri kayıtlarından gelir; değişiklik için öğrenci işlerine başvurunuz.">
        <KV
          items={[
            ["Ad soyad", `${p.user.firstName} ${p.user.lastName}`],
            ["Öğrenci no", p.studentNo],
            ["E-posta", p.user.email],
            ["Bölüm", p.user.department?.name],
            ["Fakülte", p.user.department?.faculty.name],
            ["Danışman", p.advisor ? `${p.advisor.title ?? ""} ${p.advisor.firstName} ${p.advisor.lastName}` : null],
          ]}
        />
      </Card>
      <Card title="İletişim ve kimlik bilgileri">
        <ActionForm action={saveProfileAction} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Cep telefonu" required hint={p.user.phone ? `Kayıtlı: ${formatPhone(p.user.phone)}` : undefined}>
              <input name="phone" defaultValue={p.user.phone ?? ""} className="input" placeholder="05xx xxx xx xx" />
            </Field>
            <Field label="T.C. kimlik no" required hint="Yalnızca biçim (algoritma) kontrolü yapılır.">
              <input name="tcKimlikNo" defaultValue={p.tcKimlikNo ?? ""} inputMode="numeric" maxLength={11} className="input font-mono" />
            </Field>
            <Field label="Doğum tarihi" required>
              <input name="birthDate" type="date" defaultValue={dateInput(p.birthDate)} className="input" />
            </Field>
            <Field label="Sınıf" required>
              <select name="classYear" defaultValue={p.classYear ?? ""} className="input">
                <option value="">Seçiniz</option>
                {[1, 2, 3, 4, 5, 6].map((y) => (
                  <option key={y} value={y}>
                    {y}. sınıf
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Alert tone="gray">Kişisel verileriniz yalnızca staj süreci için, kurum altyapısında işlenir. T.C. kimlik numaranız komisyon ekranlarında maskelenerek gösterilir.</Alert>
          <div className="flex justify-end">
            <SubmitButton>Kaydet</SubmitButton>
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}
