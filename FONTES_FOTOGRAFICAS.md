# Texturas de superfícies do Urban Navigation

O modo **Hiper-realista** usa mapas difusos fotoescaneados do Poly Haven para os seguintes acabamentos. A licença dos materiais é **CC0 1.0**. [Licença do Poly Haven](https://polyhaven.com/pt-BR/license)

| Superfície | Materiais fotográficos |
| --- | --- |
| Meio-fio e bordas de jardineiras | [Chipped Concrete](https://polyhaven.com/a/chipped_concrete), [Concrete Floor 01](https://polyhaven.com/a/concrete_floor_01), [Rough Concrete](https://polyhaven.com/a/rough_concrete) |
| Faixas de serviço e pisos de lote | [Concrete Pavers](https://polyhaven.com/a/concrete_pavers), [Concrete Pavers 02](https://polyhaven.com/a/concrete_pavers_02), [Cobblestone Pavement](https://polyhaven.com/a/cobblestone_pavement) |
| Circulação de pedestres | [Concrete Pavement](https://polyhaven.com/a/concrete_pavement), [Concrete Pavement 02](https://polyhaven.com/a/concrete_pavement_02), [Concrete Pavement 03](https://polyhaven.com/a/concrete_pavement_03) |
| Faixa livre e acessos | [Patterned Paving](https://polyhaven.com/a/patterned_paving), [Pavement 01](https://polyhaven.com/a/pavement_01), [Pavement 02](https://polyhaven.com/a/pavement_02) |
| Pavimento viário | [Tarred Gravel](https://polyhaven.com/a/tarred_gravel), [Asphalt Pit Lane](https://polyhaven.com/a/asphalt_pit_lane), [Asphalt 02](https://polyhaven.com/a/asphalt_02) |
| Jardins, canteiros e solo vegetado | [Leafy Grass](https://polyhaven.com/a/leafy_grass), [Sparse Grass](https://polyhaven.com/a/sparse_grass) |
| Fachadas e muros | [Red Brick](https://polyhaven.com/a/red_brick), [Whitewashed Brick](https://polyhaven.com/a/whitewashed_brick), [Concrete Wall 004](https://polyhaven.com/a/concrete_wall_004), [Concrete Wall 009](https://polyhaven.com/a/concrete_wall_009), [Granite Wall](https://polyhaven.com/a/granite_wall), [Exterior Wall Cladding](https://polyhaven.com/a/exterior_wall_cladding), [Grey Tiles](https://polyhaven.com/a/grey_tiles) |
| Telhados e acabamentos cerâmicos | [Roof Tiles](https://polyhaven.com/a/roof_tiles), [Clay Roof Tiles](https://polyhaven.com/a/clay_roof_tiles), [Clay Roof Tiles 02](https://polyhaven.com/a/clay_roof_tiles_02), [Patio Tiles](https://polyhaven.com/a/patio_tiles) |

O atlas principal `photographic_world.png` usa 64 células com 112 px úteis e uma borda periódica de 8 px de cada lado. O atlas `photographic_details.png` fornece amostras de 96 px para os acessórios, com a luminância adaptada à multiplicação pela cor original do material. Os dois arquivos mantêm as dimensões e os índices dos atlas anteriores. A exportação para PC em qualidade alta reorganiza o primeiro em 12 × 12 e mantém a mesma função de cada acabamento. As dimensões de cada foto são reduzidas para atender ao orçamento da cena no Quest.

Para refazer os dois arquivos, baixe o mapa **Diffuse** de cada fonte em JPG de 1K, com o nome `<id>.jpg`. O ID é o trecho final do endereço da página do material. Execute na raiz do projeto.

```bat
py -3 -m urban_workbench.scene_appearance godot_viewer --surface-photographs "C:\Materiais\PolyHaven"
```

Esse comando aplica as fotos aos atlas já presentes na pasta `appearance_assets`. Os mapas são redimensionados, têm as bordas ajustadas para repetição e são empacotados no mesmo layout.

## Segundo atlas de edificações

O atlas `photographic_buildings_b.png` usa uma grade de 8 × 8 com 64 acabamentos. As células foram produzidas a partir de 15 amostras geradas para representar diferentes superfícies, incluindo reboco, alvenaria, concreto, pedra, madeira, cerâmica e metal. A folha de origem está em `data/appearance/photographic_building_swatches_b.jpg`. A paleta de cada edifício determina a cor dos materiais tingíveis.

Para regenerar o atlas, execute na raiz do projeto.

```bat
py -3 -m urban_workbench.scene_building_finishes data\appearance\photographic_building_swatches_b.jpg godot_viewer\appearance_assets\photographic_buildings_b.png
```
