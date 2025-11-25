const mongoose = require('mongoose');
const Skill = require('../models/Skill');
require('dotenv').config();

const skills = [
  {
    name: 'Python Programming',
    slug: 'python-programming',
    description: 'Master Python from basics to advanced topics including data structures, OOP, and frameworks.',
    category: 'Programming',
    icon: '🐍',
    image: 'https://images.unsplash.com/photo-1526379095098-d400fd0bf935?w=800',
    trending: true,
    roadmap: [
      {
        name: 'beginner',
        topics: [
          { id: 'py-b-1', title: 'Python Basics', description: 'Learn variables, data types, operators, and basic syntax.', quizId: null, order: 1 },
          { id: 'py-b-2', title: 'Control Flow', description: 'Master if-else statements, loops, and conditional logic.', quizId: null, order: 2 },
          { id: 'py-b-3', title: 'Functions', description: 'Create and use functions, understand scope and parameters.', quizId: null, order: 3 },
          { id: 'py-b-4', title: 'Data Structures', description: 'Work with lists, tuples, dictionaries, and sets.', quizId: null, order: 4 },
        ],
      },
      {
        name: 'intermediate',
        topics: [
          { id: 'py-i-1', title: 'Object-Oriented Programming', description: 'Understand classes, objects, inheritance, and polymorphism.', quizId: null, order: 1 },
          { id: 'py-i-2', title: 'File Handling', description: 'Read from and write to files, work with different file formats.', quizId: null, order: 2 },
          { id: 'py-i-3', title: 'Exception Handling', description: 'Handle errors gracefully with try-except blocks.', quizId: null, order: 3 },
          { id: 'py-i-4', title: 'Modules & Packages', description: 'Import and create modules, work with Python packages.', quizId: null, order: 4 },
        ],
      },
      {
        name: 'advanced',
        topics: [
          { id: 'py-a-1', title: 'Decorators & Generators', description: 'Master advanced Python features for cleaner code.', quizId: null, order: 1 },
          { id: 'py-a-2', title: 'Web Development with Flask', description: 'Build web applications using Flask framework.', quizId: null, order: 2 },
          { id: 'py-a-3', title: 'Working with APIs', description: 'Create and consume RESTful APIs.', quizId: null, order: 3 },
          { id: 'py-a-4', title: 'Testing & Debugging', description: 'Write unit tests and debug Python applications.', quizId: null, order: 4 },
        ],
      },
    ],
  },
  {
    name: 'Java Programming',
    slug: 'java-programming',
    description: 'Learn Java fundamentals, OOP concepts, and build enterprise applications.',
    category: 'Programming',
    icon: '☕',
    image: 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=800',
    trending: true,
    roadmap: [
      {
        name: 'beginner',
        topics: [
          { id: 'java-b-1', title: 'Java Fundamentals', description: 'Understand Java syntax, variables, and data types.', quizId: null, order: 1 },
          { id: 'java-b-2', title: 'Control Statements', description: 'Learn loops, conditionals, and switch statements.', quizId: null, order: 2 },
          { id: 'java-b-3', title: 'Arrays & Strings', description: 'Work with arrays and string manipulation.', quizId: null, order: 3 },
          { id: 'java-b-4', title: 'Methods', description: 'Create and use methods, understand method overloading.', quizId: null, order: 4 },
        ],
      },
      {
        name: 'intermediate',
        topics: [
          { id: 'java-i-1', title: 'Object-Oriented Programming', description: 'Master classes, objects, inheritance, and interfaces.', quizId: null, order: 1 },
          { id: 'java-i-2', title: 'Collections Framework', description: 'Work with ArrayList, HashMap, HashSet, and more.', quizId: null, order: 2 },
          { id: 'java-i-3', title: 'Exception Handling', description: 'Handle exceptions and create custom exceptions.', quizId: null, order: 3 },
          { id: 'java-i-4', title: 'File I/O', description: 'Read and write files using Java I/O classes.', quizId: null, order: 4 },
        ],
      },
      {
        name: 'advanced',
        topics: [
          { id: 'java-a-1', title: 'Multithreading', description: 'Create concurrent applications with threads.', quizId: null, order: 1 },
          { id: 'java-a-2', title: 'JDBC & Database', description: 'Connect to databases and perform CRUD operations.', quizId: null, order: 2 },
          { id: 'java-a-3', title: 'Spring Framework', description: 'Build enterprise applications with Spring Boot.', quizId: null, order: 3 },
          { id: 'java-a-4', title: 'RESTful Web Services', description: 'Create REST APIs using Spring Boot.', quizId: null, order: 4 },
        ],
      },
    ],
  },
  {
    name: 'Data Science',
    slug: 'data-science',
    description: 'Explore data analysis, visualization, machine learning, and statistical modeling.',
    category: 'Data & Analytics',
    icon: '📊',
    image: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=800',
    trending: true,
    roadmap: [
      {
        name: 'beginner',
        topics: [
          { id: 'ds-b-1', title: 'Introduction to Data Science', description: 'Understand data science workflow and tools.', quizId: null, order: 1 },
          { id: 'ds-b-2', title: 'Python for Data Science', description: 'Learn NumPy and Pandas for data manipulation.', quizId: null, order: 2 },
          { id: 'ds-b-3', title: 'Data Visualization', description: 'Create charts and graphs with Matplotlib and Seaborn.', quizId: null, order: 3 },
          { id: 'ds-b-4', title: 'Statistics Basics', description: 'Understand mean, median, standard deviation, and distributions.', quizId: null, order: 4 },
        ],
      },
      {
        name: 'intermediate',
        topics: [
          { id: 'ds-i-1', title: 'Exploratory Data Analysis', description: 'Analyze datasets and extract insights.', quizId: null, order: 1 },
          { id: 'ds-i-2', title: 'Machine Learning Basics', description: 'Introduction to supervised and unsupervised learning.', quizId: null, order: 2 },
          { id: 'ds-i-3', title: 'Linear & Logistic Regression', description: 'Build predictive models using regression.', quizId: null, order: 3 },
          { id: 'ds-i-4', title: 'Classification Algorithms', description: 'Implement decision trees, SVM, and KNN.', quizId: null, order: 4 },
        ],
      },
      {
        name: 'advanced',
        topics: [
          { id: 'ds-a-1', title: 'Deep Learning', description: 'Build neural networks with TensorFlow and Keras.', quizId: null, order: 1 },
          { id: 'ds-a-2', title: 'Natural Language Processing', description: 'Process and analyze text data.', quizId: null, order: 2 },
          { id: 'ds-a-3', title: 'Time Series Analysis', description: 'Forecast trends and patterns in sequential data.', quizId: null, order: 3 },
          { id: 'ds-a-4', title: 'Big Data Technologies', description: 'Work with Spark and Hadoop for large datasets.', quizId: null, order: 4 },
        ],
      },
    ],
  },
  {
    name: 'Web Development',
    slug: 'web-development',
    description: 'Build modern web applications with HTML, CSS, JavaScript, and frameworks.',
    category: 'Development',
    icon: '🌐',
    image: 'https://images.unsplash.com/photo-1547658719-da2b51169166?w=800',
    trending: true,
    roadmap: [
      {
        name: 'beginner',
        topics: [
          { id: 'web-b-1', title: 'HTML Fundamentals', description: 'Learn HTML tags, elements, and structure.', quizId: null, order: 1 },
          { id: 'web-b-2', title: 'CSS Styling', description: 'Style websites with CSS and responsive design.', quizId: null, order: 2 },
          { id: 'web-b-3', title: 'JavaScript Basics', description: 'Understand variables, functions, and DOM manipulation.', quizId: null, order: 3 },
          { id: 'web-b-4', title: 'Git & Version Control', description: 'Manage code with Git and GitHub.', quizId: null, order: 4 },
        ],
      },
      {
        name: 'intermediate',
        topics: [
          { id: 'web-i-1', title: 'React Fundamentals', description: 'Build interactive UIs with React components.', quizId: null, order: 1 },
          { id: 'web-i-2', title: 'State Management', description: 'Manage application state with Redux.', quizId: null, order: 2 },
          { id: 'web-i-3', title: 'Backend with Node.js', description: 'Create server-side applications with Express.', quizId: null, order: 3 },
          { id: 'web-i-4', title: 'REST APIs', description: 'Design and implement RESTful services.', quizId: null, order: 4 },
        ],
      },
      {
        name: 'advanced',
        topics: [
          { id: 'web-a-1', title: 'Full-Stack Development', description: 'Integrate frontend and backend systems.', quizId: null, order: 1 },
          { id: 'web-a-2', title: 'Authentication & Security', description: 'Implement JWT, OAuth, and security best practices.', quizId: null, order: 2 },
          { id: 'web-a-3', title: 'Deployment & DevOps', description: 'Deploy applications to cloud platforms.', quizId: null, order: 3 },
          { id: 'web-a-4', title: 'Performance Optimization', description: 'Optimize apps for speed and scalability.', quizId: null, order: 4 },
        ],
      },
    ],
  },
];

const seedSkills = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      dbName: 'nextorbit'
    });
    console.log('Connected to MongoDB - nextorbit database');
    
    // Clear existing skills
    await Skill.deleteMany({});
    console.log('Cleared existing skills');
    
    // Insert new skills
    await Skill.insertMany(skills);
    console.log('✅ Skills seeded successfully with IDs, slugs, and images!');
    console.log('Database: nextorbit');
    console.log('Collection: skills');
    console.log('Documents inserted:', skills.length);
    
    process.exit(0);
  } catch (error) {
    console.error('Error seeding skills:', error);
    process.exit(1);
  }
};

seedSkills();
