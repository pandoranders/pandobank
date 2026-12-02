# PandoBank

GitHub Pages serves the interface from `main` → `/(root)`. Supabase handles password sign-in and stores transactions.

## Connect Supabase

1. In the Supabase SQL Editor, run `supabase-schema.sql`, then run the local `_private/pandobank-history.sql`. The history file contains personal data. Keep it out of Git and GitHub Pages. It imports the 39 transactions previously embedded in the HTML. Edits or additions saved in the old browser's local storage are separate. Recover those before switching the live site.
2. In **Authentication → Users**, create a confirmed email/password user for the administrator. Disable public sign-ups. Create a separate reader login for each person who needs access to their loan page.
3. Assign access in the SQL Editor. Replace the placeholder with the **User UID** of the account you created.

   ```sql
   insert into public.pandobank_access (user_id, role, account)
   values ('ADMIN_USER_UID'::uuid, 'admin', null);

   -- Optional. Run once per reader with that user's UID and account name.
   -- insert into public.pandobank_access (user_id, role, account)
   -- values ('READER_USER_UID'::uuid, 'reader', 'Ebba');
   ```

4. Set the project URL and publishable key in `supabase-config.js`. Keep passwords and secret or service-role keys in Supabase.
5. Before publishing, verify that the administrator can register and edit transactions, that each reader can see only their account, and that signed-out visitors see the login form.

If an earlier deployment included transaction history in the HTML, review that repository's visibility and commit history before publishing the updated site.
