# Unseen inputs (not from RealWaste)

Photos from Wikimedia Commons (openly licensed; follow each link for author and licence), classified with `inference.py`, the same code the web app uses. Confidence is shown with its 95% interval over 12 views of the photo.

| Photo | Expected | Prediction | Confidence (95% interval) | Correct? | Top 3 |
| --- | --- | --- | --- | --- | --- |
| [Empty cardboard box, plain background](https://commons.wikimedia.org/wiki/File:Medium_box%2C_open.jpg) | Cardboard | Cardboard | 99.3% (95.7%–99.7%) | Yes | Cardboard 99.3%, Paper 0.3%, Metal 0.2% |
| [PET water bottle, studio photo](https://commons.wikimedia.org/wiki/File:Botella_de_pl%C3%A1stico_-_PET.jpg) | Plastic | Metal | 65.9% (80.2%–98.3%) | No | Metal 65.9%, Glass 16.3%, Cardboard 7.8% |
| [Glass jar with food inside, in a fridge](https://commons.wikimedia.org/wiki/File:A_jar_of_sliced_pickled_cucumber.jpg) | Glass | Metal | 55.4% (28.6%–67.4%) | No | Metal 55.4%, Glass 25.7%, Plastic 8.6% |
| [Stack of pulp egg cartons](https://commons.wikimedia.org/wiki/File:Stack_of_egg_cartons.jpg) | Cardboard | Textile Trash | 53.2% (45.8%–91.3%) | No | Textile Trash 53.2%, Paper 20.8%, Cardboard 9.4% |
| [Several plastic household items in one photo](https://commons.wikimedia.org/wiki/File:Plastic_household_items.jpg) | Plastic | Plastic | 80.3% (28.5%–81.2%) | Yes | Plastic 80.3%, Cardboard 16.3%, Glass 1.5% |

**2 of 5 correct.**
