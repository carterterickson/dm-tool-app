# Building a 3D request on the DM's Mac

The app collects 3D model requests and turns each into a brief (Assets → 3D models). The model
itself is built by a Claude session on the DM's Mac, in Blender, because Blender can't run on
Vercel. This page is what that session follows when the DM says **"Build the next 3D request"**.

## Before the first build

1. Blender open, with the **MCP for Blender** add-on connected (3D Viewport sidebar, tab
   "MCP for Blender", button "Connect to MCP server"; it reads "Disconnect" when on).
2. In the add-on's preferences, turn on **Poly Haven** (free CC0 textures and HDRIs).
3. Characters and creatures use image-to-3D. Turn on one generator in the add-on's preferences
   (Hyper3D, Tripo, Hunyuan3D or Meshy, with your own key, or MCP for Blender Premium). These can
   cost money or credits per model. Without one, Claude models characters by hand, which looks
   stiffer.

## The loop

1. **Find the next request.** With the Supabase connector, run:

   ```sql
   select r.id, r.name, r.kind, s.brief
   from public.model_requests r
   join public.model_request_secrets s on s.request_id = r.id
   where r.status = 'approved'
   order by r.build_order nulls last, r.created_at
   limit 1;
   ```

   No Supabase connector? The DM opens the request in the app and presses **Download brief**.

2. **Mark it building** so players see progress:
   `update public.model_requests set status = 'building' where id = '<id>';`
   (or the DM presses "Mark as building").

3. **Make the folder** `~/Documents/D&D/3D requests/<slug>/` (the brief names it), save the brief
   there as `brief.md`, and save the entry's picture beside it (the brief gives its Storage path;
   the DM can also save it from the entry page).

4. **Build** from the brief: follow its Build plan, then its Checks. The brief's `Build path`
   line says which way: by hand (buildings, places, artifacts) or image-to-3D for the body with
   gear rebuilt by hand (characters, creatures). Real size, origin at the base, facing -Y.

5. **Save** everything the brief's "Files to save" lists: the `.blend`, a web `.glb` under the
   size it gives (Draco or decimate if needed), a `.stl` if it's for print, and `renders/*.png`.

6. **Hand it back.** The DM opens the request in the app and adds the `.glb` and one render under
   "Add the finished model". That links both to the entry, marks the request done, and shows the
   model on the entry page, in the players' wiki once they know the entry, and on the TV.

## Rules

- Never put anything from "Hidden details" in a player-facing file name or render title.
- The app only stores the web `.glb` (Supabase Free has 1 GB for everything). Keep the `.blend`
  and print files on the Mac.
