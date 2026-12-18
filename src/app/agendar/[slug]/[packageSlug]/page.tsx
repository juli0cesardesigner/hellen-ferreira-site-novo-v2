import { fetchSessionBySlug } from "@/lib/actions/booking-actions";
import { notFound } from "next/navigation";
import BookingWizard from "@/components/booking/BookingWizard";
import { Metadata } from "next";
import { Package } from "@/types/database";
import { getCategoryDynamicMetadata } from "@/lib/seo-metadata";

interface PageProps {
  params: Promise<{ slug: string; packageSlug: string }>;
  searchParams?: Promise<{ modality?: string }>;
}

export const revalidate = 0;

function findPackageBySlug(packages: Package[] | undefined, rawSlug: string): Package | undefined {
  if (!packages || packages.length === 0) return undefined;
  let decoded = rawSlug;
  try {
    decoded = decodeURIComponent(rawSlug);
  } catch {
    decoded = rawSlug;
  }
  return packages.find((p: Package) => p.slug === decoded || p.slug === rawSlug);
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string; packageSlug: string }> }): Promise<Metadata> {
  const { slug, packageSlug } = await params;
  const { session } = await fetchSessionBySlug(slug);

  if (!session) {
    return { title: "Serviço não encontrado | Hellen Ferreira" };
  }

  const pkg = findPackageBySlug(session.session_packages, packageSlug);
  const packageName = pkg ? pkg.name : "";

  return getCategoryDynamicMetadata({
    category: slug,
    title: `Agendar ${session.name} ${packageName} | Hellen Ferreira`,
    description: `Agende agora sua sessão de ${session.name} (${packageName}) com Hellen Ferreira.`,
    path: `/agendar/${slug}/${packageSlug}`,
  });
}

export default async function AgendarPackagePage({ params, searchParams }: PageProps) {
  const { slug, packageSlug } = await params;
  const sParams = await searchParams;
  
  const { session } = await fetchSessionBySlug(slug);
  
  if (!session) {
    notFound();
  }

  const pkg = findPackageBySlug(session.session_packages, packageSlug);
  
  if (!pkg) {
    // Se o slug do pacote não existir, podemos ou dar 404 ou redirecionar para o padrão
    notFound();
  }

  const initialModality = sParams?.modality === 'print' || sParams?.modality === 'impressa' ? 'print' : 'digital';

  return (
    <BookingWizard 
      initialSessionId={session.id} 
      initialTier={pkg.tier_order}
      initialPackageId={pkg.id}
      initialModality={initialModality}
    />
  );
}
