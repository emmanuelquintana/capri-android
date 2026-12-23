"""
Nombres comunes de Capri 9.11.0: datos puros, sin red.

Cada idioma tiene EXACTAMENTE 500 palabras: ~460 nombres de persona comunes (con diminutivos y apodos usuales) y ~40
palabras de contacto de familia o de uso. Cada una se graba SOLA como «Nombre.» (con punto final), para que la app la
una a una con un saludo grabado (hi.*) sin tener que generarla con la voz al momento.

Regla de repetidos: se compara con plain(), la misma que usa CapriVoice.kt (minúsculas, sin acentos, sin signos).
José y Jose son el mismo nombre: solo va el escrito con acentos correctos.
"""
import re
import unicodedata

ES_PERSONAS = [
    # hombres
    "José", "Juan", "Carlos", "Luis", "Miguel", "Jorge", "Pedro", "Pablo", "Antonio", "Francisco", "Javier",
    "Alejandro", "Rafael", "Manuel", "Diego", "Fernando", "Ricardo", "Roberto", "Eduardo", "Sergio", "Raúl", "Ramón",
    "Rubén", "Óscar", "Héctor", "Iván", "Adrián", "Gerardo", "Alberto", "Arturo", "Enrique", "Gabriel", "Mario",
    "Víctor", "Marco", "Andrés", "Ángel", "Jesús", "Ignacio", "Daniel", "David", "Mateo", "Santiago", "Sebastián",
    "Nicolás", "Emiliano", "Benjamín", "Leonardo", "Julián", "Esteban", "Martín", "Tomás", "Felipe", "Hugo", "Gustavo",
    "Alfredo", "Armando", "Ernesto", "Guillermo", "Salvador", "César", "Rodrigo", "Ismael", "Joaquín", "Lorenzo",
    "Emilio", "Gonzalo", "Ulises", "Darío", "Bruno", "Samuel", "Alonso", "Aitor", "Iker", "Unai", "Mikel", "Xavi",
    "Joan", "Jordi", "Marc", "Albert", "Pau", "Oriol", "Quim", "Toni", "Paco", "Pepe", "Memo", "Chuy", "Nacho", "Toño",
    "Lalo", "Beto", "Tito", "Polo", "Chema", "Paquito", "Kiko", "Manolo", "Nando", "Rulo", "Checo", "Chava", "Chucho",
    "Gera", "Fer", "Kike", "Jaime", "Teo", "Pancho", "Chente", "Cheo", "Tavo", "Gabo", "Edu", "Migue", "Dani", "Alex",
    "Ale", "Goyo", "Cuco", "Coco", "Nico", "Chris", "Kevin", "Brayan", "Bryan", "Jonathan", "Jairo", "Erick", "Omar",
    "Abel", "Noé", "Gael", "Axel", "Eder", "Adán", "Ezequiel", "Mauricio", "Saúl", "Lucio", "Rolando", "Aurelio",
    "Cristóbal", "Eugenio", "Fidel", "Heriberto", "Anselmo", "Baltasar", "Florentino", "Crispín", "Gil", "Hernán",
    "Ramiro", "Benito", "Facundo", "Nelson", "Mauro", "Lautaro", "Matías", "Agustín", "Franco", "Thiago",
    "Maximiliano", "Cristian", "Walter", "Claudio", "Rogelio", "Gregorio", "Simón", "Efraín", "Porfirio", "Modesto",
    # mujeres
    "María", "Carmen", "Ana", "Laura", "Sofía", "Lucía", "Valeria", "Daniela", "Camila", "Andrea", "Paula", "Fernanda",
    "Gabriela", "Patricia", "Mónica", "Claudia", "Sandra", "Diana", "Adriana", "Alejandra", "Isabel", "Elena", "Rocío",
    "Pilar", "Marta", "Lorena", "Natalia", "Julia", "Mariana", "Ximena", "Regina", "Renata", "Constanza", "Valentina",
    "Jimena", "Itzel", "Yolanda", "Teresa", "Rosa", "Lupita", "Guadalupe", "Concepción", "Mercedes", "Dolores",
    "Esperanza", "Beatriz", "Silvia", "Verónica", "Gloria", "Leticia", "Lourdes", "Sara", "Irene", "Nuria", "Clara",
    "Eva", "Lola", "Pepita", "Conchi", "Mari", "Charo", "Nena", "Chayo", "Lety", "Mayra", "Paty", "Vero", "Cony",
    "Sofi", "Lu", "Mony", "Marisol", "Brenda", "Karla", "Karen", "Jessica", "Vanessa", "Stephanie", "Cecilia", "Olga",
    "Inés", "Blanca", "Amparo", "Noemí", "Yesenia", "Nayeli", "Abril", "Fátima", "Lilia", "Aurora", "Victoria",
    "Ángela", "Alba", "Eugenia", "Consuelo", "Dulce", "Perla", "Rebeca", "Reyna", "Liliana", "Gaby", "Nancy",
    "Griselda", "Angélica", "Marisela", "Elsa", "Yadira", "Tere", "Chela", "Nieves", "Socorro", "Soledad", "Remedios",
    "Pili", "Paquita", "Tita", "Chayito", "Rita", "Lidia", "Miriam", "Sonia", "Raquel", "Silvana", "Mireya", "Bety",
    "Ari", "Jazmín", "Xóchitl", "Citlali", "Yareli", "Maite", "Itziar", "Ainhoa", "Leire", "Naiara", "Olivia", "Mia",
    "Emma", "Chiquis",
    # más hombres
    "Vicente", "Julio", "Bernardo", "Isidro", "Jacinto", "Lázaro", "Marcial", "Plácido", "Raimundo", "Tadeo",
    "Valentín", "Zacarías", "Brian", "Emanuel", "Josué", "Elías", "Moisés", "Aarón", "Alan", "Leandro", "Patricio",
    "Joel", "Ariel", "Gilberto", "Israel", "Juanito", "Pepito", "Pedrito", "Carlitos", "Luisito", "Miguelito",
    "Jorgito", "Tonito", "Rafita", "Ramoncito",
    # más mujeres
    "Adela", "Agustina", "Alicia", "Amelia", "Antonia", "Araceli", "Aída", "Bárbara", "Berta", "Bianca", "Brisa",
    "Candela", "Carla", "Carolina", "Catalina", "Cristina", "Dalia", "Delia", "Edith", "Elisa", "Emilia", "Estela",
    "Fabiola", "Flor", "Francisca", "Gabi", "Gema", "Graciela", "Hilda", "Imelda", "Ingrid", "Isabela", "Janet",
    "Josefina", "Juana", "Karina", "Katia", "Laila", "Lara", "Leonor", "Lucero", "Luz", "Magdalena", "Maribel",
    "Marina", "Martina", "Matilde", "Mayte", "Micaela", "Milagros", "Minerva", "Nadia", "Noelia", "Odette", "Oriana",
    "Rafaela", "Rosario", "Rubí", "Samanta", "Sol", "Susana", "Tatiana", "Ursula", "Violeta", "Wendy", "Yuliana",
    "Zaira", "Lulú", "Mayela", "Lupe", "Mariela", "Teodora", "Ivonne", "Coral", "Nerea", "Estefanía",
    # más hombres y mujeres
    "Édgar", "Aldo", "Gerson", "Ricky", "Fabián", "Bernabé", "Clemente", "Dimas", "Eliseo", "Gaspar", "Genaro",
    "Humberto", "Lucas", "Ramsés", "Ruperto", "Sixto", "Teodoro", "Rigo", "Aurelia", "Cándida", "Dafne", "Eloísa",
    "Fabiana", "Hortensia", "Jacinta", "Kenia", "Liz", "Lía", "Nora", "Olimpia", "Paloma", "Queta", "Rosalba",
    "Sabina", "Tamara", "Vilma", "Yazmín",
]

ES_CONTACTO = [
    "Mamá", "Papá", "Abuela", "Abuelo", "Abuelita", "Abuelito", "Amor", "Mi amor", "Cariño", "Jefe", "Jefa", "Doctor",
    "Doctora", "Trabajo", "Casa", "Tía", "Tío", "Hermano", "Hermana", "Primo", "Prima", "Esposo", "Esposa", "Novio",
    "Novia", "Hijo", "Hija", "Maestra", "Maestro", "Banco", "Oficina", "Escuela", "Taxi", "Pizza", "Mecánico",
    "Compadre", "Comadre", "Vecino", "Vecina", "Cumpleaños",
]

EN_PERSONAS = [
    # men
    "James", "John", "Robert", "Michael", "William", "David", "Richard", "Joseph", "Thomas", "Charles", "Christopher",
    "Daniel", "Matthew", "Anthony", "Mark", "Donald", "Steven", "Paul", "Andrew", "Joshua", "Kenneth", "Kevin", "Brian",
    "George", "Timothy", "Ronald", "Edward", "Jason", "Jeffrey", "Ryan", "Jacob", "Gary", "Nicholas", "Eric", "Jonathan",
    "Stephen", "Larry", "Justin", "Scott", "Brandon", "Benjamin", "Samuel", "Gregory", "Alexander", "Frank", "Patrick",
    "Raymond", "Jack", "Dennis", "Jerry", "Tyler", "Aaron", "Jose", "Adam", "Nathan", "Henry", "Douglas", "Zachary",
    "Peter", "Kyle", "Ethan", "Walter", "Noah", "Jeremy", "Christian", "Keith", "Roger", "Terry", "Gerald", "Harold",
    "Sean", "Austin", "Carl", "Arthur", "Lawrence", "Dylan", "Jesse", "Jordan", "Bryan", "Billy", "Bruce", "Gabriel",
    "Joe", "Logan", "Albert", "Willie", "Alan", "Juan", "Wayne", "Elijah", "Randy", "Roy", "Vincent", "Ralph", "Eugene",
    "Russell", "Bobby", "Mason", "Philip", "Louis", "Mike", "Jim", "Bob", "Tom", "Dan", "Ben", "Sam", "Max", "Alex",
    "Nick", "Chris", "Matt", "Tony", "Steve", "Rick", "Ted", "Ed", "Ray", "Hank", "Pete", "Jake", "Luke", "Eli", "Owen",
    "Leo", "Miles", "Oliver", "Liam", "Lucas", "Mateo", "Carlos", "Miguel", "Luis", "Diego", "Ricardo", "Hector",
    "Marco", "Pablo", "Ivan", "Chuy", "Memo", "Nacho", "Pepe", "Fernando", "Eduardo", "Rafael", "Manny", "Gus", "Hugo",
    "Oscar", "Sergio", "Andres", "Angel", "Enrique", "Javier", "Rodrigo", "Cesar", "Armando", "Ramon", "Tito", "Lalo",
    "Beto", "Chino", "Paco", "Dom", "Gil",
    # women
    "Mary", "Patricia", "Jennifer", "Linda", "Elizabeth", "Barbara", "Susan", "Jessica", "Sarah", "Karen", "Nancy",
    "Lisa", "Betty", "Margaret", "Sandra", "Ashley", "Kimberly", "Emily", "Donna", "Michelle", "Dorothy", "Carol",
    "Amanda", "Melissa", "Deborah", "Stephanie", "Rebecca", "Sharon", "Laura", "Cynthia", "Kathleen", "Amy", "Shirley",
    "Angela", "Helen", "Anna", "Brenda", "Pamela", "Nicole", "Emma", "Samantha", "Katherine", "Christine", "Debra",
    "Rachel", "Catherine", "Carolyn", "Janet", "Ruth", "Maria", "Heather", "Diane", "Virginia", "Julie", "Joyce",
    "Victoria", "Olivia", "Kelly", "Christina", "Lauren", "Joan", "Evelyn", "Judith", "Megan", "Andrea", "Cheryl",
    "Hannah", "Jacqueline", "Martha", "Gloria", "Teresa", "Ann", "Sara", "Madison", "Frances", "Kathryn", "Janice",
    "Jean", "Abigail", "Alice", "Judy", "Sophia", "Grace", "Denise", "Amber", "Doris", "Marilyn", "Danielle", "Beverly",
    "Isabella", "Theresa", "Diana", "Natalie", "Brittany", "Charlotte", "Marie", "Kayla", "Alexis", "Lori", "Liz",
    "Bella", "Jess", "Jen", "Kate", "Katie", "Meg", "Sue", "Becky", "Patty", "Betsy", "Cathy", "Peggy", "Vicky",
    "Jenny", "Annie", "Lucy", "Molly", "Sally", "Ginny", "Hazel", "Ivy", "Ruby", "Zoe", "Chloe", "Lily", "Ella", "Ava",
    "Mia", "Nora", "Eva", "Rose", "Rosa", "Sofia", "Lucia", "Carmen", "Elena", "Gabriela",
    # más hombres
    "Earl", "Glenn", "Howard", "Jay", "Jon", "Lee", "Leroy", "Marcus", "Martin", "Mitchell", "Nathaniel", "Neil",
    "Norman", "Preston", "Quentin", "Randall", "Rob", "Rodney", "Ross", "Sammy", "Seth", "Shane", "Stanley", "Todd",
    "Tommy", "Trevor", "Troy", "Wesley", "Clarence", "Cody", "Connor", "Corey", "Dale", "Darren", "Dean", "Derek",
    "Dominic", "Evan", "Floyd", "Gavin", "Grant", "Hugh", "Ian", "Isaac", "Jared", "Jeff", "Joel", "Johnny", "Kurt",
    "Leon", "Levi", "Marshall", "Micah", "Noel", "Otis", "Phil", "Quinn", "Reed", "Rex", "Riley", "Rudy", "Simon",
    "Spencer", "Stuart", "Taylor", "Tim", "Toby", "Vernon", "Wade", "Warren", "Wes", "Xavier", "Zach", "Ezra", "Felix",
    "Hal", "Jasper", "Julian", "Kai", "Nate", "Rocco", "Sawyer", "Wyatt",
    # más mujeres
    "Abby", "Adele", "Alexandra", "Alison", "Allison", "Amelia", "Anita", "Annette", "Audrey", "Autumn", "Bonnie",
    "Brooke", "Camille", "Candace", "Carla", "Carly", "Cassandra", "Cecilia", "Celia", "Charlene", "Chelsea", "Cindy",
    "Claire", "Colleen", "Connie", "Crystal", "Daisy", "Dana", "Erin", "Eleanor", "Elaine", "Esther", "Faith", "Fiona",
    "Gail", "Gina", "Harper", "Hayley", "Holly", "Irene", "Iris", "Jade", "Jane", "Jasmine", "Josephine", "Joy", "Kara",
    "Kathy", "Kendra", "Kristen", "Leah", "Leslie", "Lillian", "Lydia", "Mabel", "Maggie", "Mandy", "Naomi", "Nina",
    "Paige", "Penny", "Phyllis", "Priscilla", "Rita", "Roxanne", "Sadie", "Shannon", "Sierra", "Stella", "Summer",
    "Tara", "Tina", "Vera", "Willow",
]

EN_CONTACTO = [
    "Mom", "Dad", "Grandma", "Grandpa", "Honey", "Babe", "Sweetheart", "Boss", "Doctor", "Work", "Home", "Aunt", "Uncle",
    "Brother", "Sister", "Wife", "Husband", "Teacher", "Bank", "Office", "School", "Taxi", "Pizza", "Mechanic", "Cousin",
    "Son", "Daughter", "Neighbor", "Dentist", "Hospital", "Pharmacy", "Kitchen", "Birthday", "Darling", "Nana", "Papa",
    "Auntie", "Bro", "Sis", "My love",
]


def plain(s: str) -> str:
    """Igual que CapriVoice.kt plain(): minúsculas, sin acentos, sin signos; espacios sueltos."""
    s = unicodedata.normalize("NFD", s.lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[\W_]+", " ", s).strip()


def slug(s: str) -> str:
    """Parte del id: el nombre plegado con guiones bajos (mi amor → mi_amor)."""
    return plain(s).replace(" ", "_")


NOMBRES = {"es-MX": ES_PERSONAS + ES_CONTACTO, "en-US": EN_PERSONAS + EN_CONTACTO}
