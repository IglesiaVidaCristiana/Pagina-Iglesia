import defaultChurchLogo from '@/src/assets/images/church_emblem_logo_1796271697556.jpg';

/**
 * ARCHIVO DE CONFIGURACIÓN DE LA IGLESIA
 *
 * Edita este archivo para personalizar el nombre, logotipo, programas de formación
 * y ministerios iniciales de tu congregación.
 */
export interface ChurchProgramConfig {
  slug: string;
  name: string;
  description: string;
  sortOrder: number;
}

export interface ChurchMinistryConfig {
  slug: string;
  name: string;
  description: string;
}

export const CHURCH_CONFIG = {
  // Nombre e identidad de la iglesia
  name: 'Iglesia Vida Cristiana',
  shortName: 'Vida Cristiana',
  platformTitle: 'Camino Pastoral',
  platformSubtitle: 'Integración, Formación y Servicio',

  // Logotipo: puedes reemplazar `defaultChurchLogo` por una ruta local en /public o una URL HTTPS
  logoUrl: defaultChurchLogo,

  // Colores principales de referencia (Azul oscuro y Dorado)
  colors: {
    primaryNavy: '#0F2544',
    accentGold: '#C6922C',
  },

  // Código de país por defecto para enlaces rápidos de WhatsApp (ej. '52' México, '57' Colombia, '34' España, '1' EE.UU.)
  defaultPhoneCountryCode: '',

  // Programas de formación (Apartado 2: Graduados)
  programs: [
    {
      slug: 'conectate-1',
      name: 'Conéctate 1',
      description: 'Primer paso de integración, bienvenida y fundamentos de la fe.',
      sortOrder: 1,
    },
    {
      slug: 'conectate-2',
      name: 'Conéctate 2',
      description: 'Identidad en la familia de la iglesia, dones y propósito.',
      sortOrder: 2,
    },
    {
      slug: 'discipulado-1',
      name: 'Discipulado 1',
      description: 'Crecimiento espiritual, hábitos devocionales y madurez cristiana.',
      sortOrder: 3,
    },
    {
      slug: 'discipulado-2',
      name: 'Discipulado 2',
      description: 'Formación de carácter, liderazgo y preparación para servir.',
      sortOrder: 4,
    },
  ] satisfies ChurchProgramConfig[],

  // Lista inicial de ministerios (Apartado 3: Incorporación)
  // Nota: Una vez conectado a Supabase, el administrador puede agregar o quitar ministerios desde la plataforma.
  defaultMinistries: [
    {
      slug: 'alabanza',
      name: 'Alabanza',
      description: 'Músicos, voces y equipo de adoración congregacional.',
    },
    {
      slug: 'ujieres',
      name: 'Ujieres',
      description: 'Anfitriones, bienvenida, orden y atención en reuniones.',
    },
    {
      slug: 'ninos',
      name: 'Niños',
      description: 'Enseñanza, cuidado y discipulado infantil.',
    },
    {
      slug: 'jovenes',
      name: 'Jóvenes',
      description: 'Acompañamiento, grupos y liderazgo juvenil.',
    },
    {
      slug: 'multimedia',
      name: 'Multimedia',
      description: 'Audio, proyección, transmisión y producción visual.',
    },
  ] satisfies ChurchMinistryConfig[],
} as const;
