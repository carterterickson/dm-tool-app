-- Pictures from Rapid Assets (Carter, Dec 9): picture requests ride the same request, approval,
-- build list and log as 3D models. `medium` says which one a request asks for.
alter table public.model_requests add column if not exists medium text not null default 'model'
  check (medium in ('model', 'picture'));
alter table public.model_generations drop constraint if exists model_generations_preset_check;
alter table public.model_generations add constraint model_generations_preset_check
  check (preset in ('draft', 'good', 'best', 'standard', 'high', 'picture'));
-- import: a picture already made on rapidassets.ai, brought in with one click.
alter table public.model_generations drop constraint if exists model_generations_source_check;
alter table public.model_generations add constraint model_generations_source_check
  check (source in ('text', 'image', 'import'));
