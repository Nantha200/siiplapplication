import { Id, Project, ProjectImage, ProjectMedia } from '../types/api';
import { resolveMediaUrl } from '../utils/media';

/**
 * Curated signature projects by Santhosh Infinity Infra.
 * Decoupled from legacy /api/projects endpoint which does not exist on PMS backend.
 */
const CURATED_PROJECTS: Project[] = [
  {
    id: 1,
    name: 'Nilaya Luxury Villa',
    projectType: 'Residential Villa',
    location: 'Bengaluru, Karnataka',
    address: 'Hennur Road, Bengaluru',
    builtUpArea: 4200,
    projectStatus: 'Handed Over',
    description: 'Bespoke contemporary multi-level duplex residence crafted with premium Italian marble and energy-efficient architecture.',
    developer: 'Santhosh Infinity Infra',
    phone: '+91 6369018178',
    email: 'support@santhoshinfinityinfra.com',
  },
  {
    id: 2,
    name: 'The Grand Residence',
    projectType: 'Modern Duplex',
    location: 'Coimbatore, Tamil Nadu',
    address: 'Mettupalayam Road, Coimbatore',
    builtUpArea: 3850,
    projectStatus: 'Completed',
    description: 'High-end residential structure blending traditional Vastu compliance with luxury exterior textures and smart living spaces.',
    developer: 'Santhosh Infinity Infra',
    phone: '+91 6369018178',
    email: 'support@santhoshinfinityinfra.com',
  },
  {
    id: 3,
    name: 'Serene Haven Villa',
    projectType: 'Eco Architecture',
    location: 'Whitefield, Bengaluru',
    address: 'Whitefield, Bengaluru',
    builtUpArea: 5100,
    projectStatus: 'Handed Over',
    description: 'Lush greenery integrated living with solar ready roof-lines, custom landscaped patio, and double height foyer.',
    developer: 'Santhosh Infinity Infra',
    phone: '+91 6369018178',
    email: 'support@santhoshinfinityinfra.com',
  },
];

/** Returns signature projects without calling legacy /api/projects. */
export async function getProjects(): Promise<Project[]> {
  return CURATED_PROJECTS;
}

/** Looks up a project by ID from curated projects list. */
export async function getProjectById(projectId: Id): Promise<Project | undefined> {
  return CURATED_PROJECTS.find(p => String(p.id) === String(projectId));
}

/** Returns project media. */
export async function getProjectImages(_projectId: Id, _section?: string): Promise<ProjectMedia[]> {
  return [];
}

/** Field normalization for project images. */
export function normalizeProjectImages(list: ProjectImage[]): ProjectMedia[] {
  return list
    .map(image => {
      const raw = image.imageUrl || image.url || image.filePath || image.path;
      return {
        id: image.id,
        name: image.name || image.fileName || image.originalName || `Image ${image.id ?? ''}`.trim(),
        url: resolveMediaUrl(raw),
        focalPoint: (image.focalPoint || image.objectPosition || '') as string,
      };
    })
    .filter(m => m.url);
}

/** Display-name fallbacks used when normalising a project. */
export function projectDisplay(p: Project) {
  return {
    name: p.name || `Project ${p.id}`,
    developer: p.developer || '',
    location: p.location || p.address || '',
    survey: p.surveyNumber || '',
    phone: p.phone || '',
    email: p.email || '',
  };
}
