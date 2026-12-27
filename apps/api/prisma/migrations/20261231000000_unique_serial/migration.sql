-- Written by hand: Prisma can not describe an index on an expression.
-- One serial number belongs to one asset of a company. Capital letters and spaces do not matter.
CREATE UNIQUE INDEX assets_company_id_serial_no_key
  ON assets (company_id, lower(regexp_replace(serial_no, '\s+', ' ', 'g')));
