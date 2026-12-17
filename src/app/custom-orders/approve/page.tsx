import { getQuotationByApprovalToken } from "@/app/actions/custom-order-actions";
import QuotationApprovalClient from "@/components/sections/QuotationApprovalClient";

export const dynamic = "force-dynamic";

export default async function CustomOrderQuotationApprovePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token = "" } = await searchParams;
  const res = await getQuotationByApprovalToken(token);

  return (
    <main className="min-h-screen bg-[#FFF8F3] pt-40 pb-24 px-4 sm:px-6 font-body">
      <QuotationApprovalClient
        rawToken={token}
        quotation={res.quotation}
        initialError={res.error}
      />
    </main>
  );
}
