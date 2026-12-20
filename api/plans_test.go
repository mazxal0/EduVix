package main

import "testing"

func TestCatalogQuote(t *testing.T) {
	list := []planSpec{{"Standard", 399, 4788, 1024}}
	for _, x := range []struct {
		name   string
		months int
		amount int64
	}{{"Standard", 1, 39900}, {"Standard", 12, 478800}, {"Fake", 1, 0}, {"Standard", 0, 0}} {
		amount, err := quote(list, x.name, x.months)
		if amount != x.amount || (err != nil) != (amount == 0) {
			t.Fatal(x)
		}
	}
}
