-- O contato livre passa a se chamar telefone. Endereço entra para pessoa física e jurídica e é opcional.
alter table pessoas rename column contato to telefone;

alter table pessoas add column if not exists cep text not null default '';
alter table pessoas add column if not exists logradouro text not null default '';
alter table pessoas add column if not exists numero text not null default '';
alter table pessoas add column if not exists complemento text not null default '';
alter table pessoas add column if not exists bairro text not null default '';
alter table pessoas add column if not exists cidade text not null default '';
alter table pessoas add column if not exists uf text not null default '';
