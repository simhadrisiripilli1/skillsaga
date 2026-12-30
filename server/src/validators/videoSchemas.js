import { z } from 'zod';

export const videoRequestSchema = z.object({
  regenerate: z.boolean().optional().default(false),
});

export const cartoonVideoOutputSchema = z.object({
  title: z.string().min(1).max(120),
  characterName: z.string().min(1).max(60),
  scenes: z
    .array(
      z.object({
        sceneNumber: z.number().int().positive(),
        title: z.string().min(1).max(60),
        narration: z.string().min(1).max(320),
        subtitle: z.string().min(1).max(180),
        badgeText: z.string().min(1).max(24),
        durationSec: z.number().min(4).max(14).default(7),
        bgMood: z
          .enum(['sunny', 'sky', 'mint', 'sunset', 'night', 'lavender'])
          .default('sky'),
        characterMood: z
          .enum(['happy', 'thinking', 'excited', 'warning', 'celebrating'])
          .default('happy'),
        characterEmoji: z.string().min(1).max(8).default('🤖'),
        propEmoji: z.string().min(1).max(8).default('💡'),
      })
    )
    .min(4)
    .max(6),
});
