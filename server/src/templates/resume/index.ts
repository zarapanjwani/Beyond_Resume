import type { BuilderData, TemplateName } from '../../schemas/builder.js';
import { classicTemplate } from './classic.js';
import { creativeTemplate } from './creative.js';
import { modernTemplate } from './modern.js';
import { professionalTemplate } from './professional.js';

const TEMPLATE_FNS: Record<TemplateName, (d: BuilderData) => string> = {
  classic: classicTemplate,
  creative: creativeTemplate,
  modern: modernTemplate,
  professional: professionalTemplate,
};

/** One function for both the live preview and the PDF, so they always match. */
export const renderResumeHtml = (data: BuilderData, template: TemplateName): string => TEMPLATE_FNS[template](data);

export const TEMPLATE_LABELS: Record<TemplateName, string> = { classic: 'Classic', creative: 'Creative', modern: 'Modern', professional: 'Professional' };
