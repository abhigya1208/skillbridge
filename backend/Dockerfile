FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build
COPY pom.xml .
COPY src ./src
RUN mvn -B -ntp clean package

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /build/target/skillbridge.jar ./skillbridge.jar
ENV SERVER_ADDRESS=0.0.0.0 SECURE_COOKIES=true MYSQL_RESUMES=true RESUME_DIR=/tmp/skillbridge-resumes
USER 10001:10001
ENTRYPOINT ["java","-jar","/app/skillbridge.jar"]
