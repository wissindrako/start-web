-- Service credentials of the external systems already registered also get
-- the new picture:write scope (a person changes their profile image from one
-- of them). New ones get it from SERVICE_SCOPES when they are created.
UPDATE identidad."oauthClient" c
   SET "clientCredentialsScopes" = (
         SELECT jsonb_agg(DISTINCT s)::text
           FROM jsonb_array_elements_text(
                  coalesce(nullif(c."clientCredentialsScopes", ''), '[]')::jsonb
                  || '["picture:write"]'::jsonb
                ) AS s
       )
 WHERE c."clientId" IN (
         SELECT "serviceClientId" FROM acceso.external_system
          WHERE "serviceClientId" IS NOT NULL
       );
