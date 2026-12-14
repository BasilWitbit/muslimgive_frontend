import { redirect } from 'next/navigation'

type PageProps = {
  params: Promise<{ charityId: string }>
}

export default async function CharityAssessmentSheetPage({ params }: PageProps) {
  const { charityId } = await params
  redirect(`/charities/${charityId}`)
}
