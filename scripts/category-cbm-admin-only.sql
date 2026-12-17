-- Restrict product mapping write access to profiles with the admin role.
-- Existing INSERT, UPDATE, and DELETE policies call this function.

CREATE OR REPLACE FUNCTION public.can_manage_product_material_mappings()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND lower(btrim(coalesce(role, ''))) = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION public.can_manage_product_material_mappings() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_manage_product_material_mappings() TO authenticated;
