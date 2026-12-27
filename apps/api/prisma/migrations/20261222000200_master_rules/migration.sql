-- The normal unique index lets the same name repeat when category_id is NULL.
CREATE UNIQUE INDEX problem_types_general_name_key ON problem_types (company_id, name) WHERE category_id IS NULL;
