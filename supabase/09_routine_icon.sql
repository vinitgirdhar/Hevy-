-- 09 · Workout icons + wider colour palette
-- Each saved workout can now pick one of 20 icons and one of 10 colours in the editor.

alter table public.routines
  add column if not exists icon text not null default 'book';

alter table public.routines drop constraint if exists routines_icon_check;
alter table public.routines add constraint routines_icon_check check (icon in (
  'book','dumbbell','flame','zap','heart','mountain','footprints','target','trophy','rocket',
  'activity','bike','timer','star','crown','swords','shield','sun','moon','leaf'
));

alter table public.routines drop constraint if exists routines_color_check;
alter table public.routines add constraint routines_color_check check (color in (
  'yellow','green','red','blue','purple','orange','pink','teal','indigo','lime'
));
