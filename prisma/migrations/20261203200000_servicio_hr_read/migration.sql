-- Service credentials of the external systems already registered also get
-- the new hr:read scope (heads and posts on a date). New ones get it from
-- SERVICE_SCOPES when they are created.
UPDATE identidad."oauthClient" c
   SET "clientCredentialsScopes" = (
         SELECT jsonb_agg(DISTINCT s)::text
           FROM jsonb_array_elements_text(
                  coalesce(nullif(c."clientCredentialsScopes", ''), '[]')::jsonb
                  || '["hr:read"]'::jsonb
                ) AS s
       )
 WHERE c."clientId" IN (
         SELECT "serviceClientId" FROM acceso.external_system
          WHERE "serviceClientId" IS NOT NULL
       );
